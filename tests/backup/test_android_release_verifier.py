import os
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from scripts.android import verify_release_artifacts as verifier  # noqa: E402


def _encode_varint(value: int) -> bytes:
    out = bytearray()
    while True:
        part = value & 0x7F
        value >>= 7
        if value:
            out.append(part | 0x80)
        else:
            out.append(part)
            return bytes(out)


def _encode_field_bytes(field_num: int, payload: bytes) -> bytes:
    return _encode_varint((field_num << 3) | 2) + _encode_varint(len(payload)) + payload


def _encode_field_varint(field_num: int, value: int) -> bytes:
    return _encode_varint((field_num << 3) | 0) + _encode_varint(value)


def _encode_proto_attr(
    name: str,
    str_val: str = "",
    *,
    bool_val: bool | None = None,
    int_val: int | None = None,
) -> bytes:
    parts = [_encode_field_bytes(2, name.encode("utf-8"))]
    if str_val:
        parts.append(_encode_field_bytes(3, str_val.encode("utf-8")))
    if bool_val is not None or int_val is not None:
        prim = b""
        if bool_val is not None:
            prim += _encode_field_varint(9, 1 if bool_val else 0)
        if int_val is not None:
            prim += _encode_field_varint(6, int_val)
        item = _encode_field_bytes(6, prim)
        parts.append(_encode_field_bytes(6, item))
    return b"".join(parts)


def _encode_proto_element(
    name: str,
    attrs: list[bytes] | None = None,
    children: list[bytes] | None = None,
) -> bytes:
    parts = [_encode_field_bytes(3, name.encode("utf-8"))]
    for attr in attrs or []:
        parts.append(_encode_field_bytes(4, attr))
    for child in children or []:
        parts.append(_encode_field_bytes(5, _encode_field_bytes(1, child)))
    return b"".join(parts)


def _build_proto_manifest(
    *,
    package: str = verifier.EXPECTED_APPLICATION_ID,
    min_sdk: int = 23,
    cleartext: bool = False,
    debuggable: bool | None = False,
    allow_backup: bool = False,
    nsc: str | None = None,
    permissions: list[str] | None = None,
) -> bytes:
    perm_elems = [
        _encode_proto_element("uses-permission", [_encode_proto_attr("name", p)])
        for p in (permissions if permissions is not None else ["android.permission.INTERNET"])
    ]
    uses_sdk = _encode_proto_element(
        "uses-sdk",
        [_encode_proto_attr("minSdkVersion", int_val=min_sdk)],
    )
    app_attrs = [
        _encode_proto_attr("usesCleartextTraffic", bool_val=cleartext),
        _encode_proto_attr("allowBackup", bool_val=allow_backup),
    ]
    if debuggable is not None:
        app_attrs.append(_encode_proto_attr("debuggable", bool_val=debuggable))
    if nsc is not None:
        app_attrs.append(_encode_proto_attr("networkSecurityConfig", str_val=nsc))
    app_elem = _encode_proto_element("application", app_attrs)
    manifest_elem = _encode_proto_element(
        "manifest",
        [_encode_proto_attr("package", package)],
        [*perm_elems, uses_sdk, app_elem],
    )
    return _encode_field_bytes(1, manifest_elem)


VALID_AAPT2_TREE = """N: android=http://schemas.android.com/apk/res/android
  E: manifest (line=2)
    A: package="org.trazabilidad.trazabilidad_android_b" (Raw: "org.trazabilidad.trazabilidad_android_b")
    E: uses-sdk (line=5)
      A: android:minSdkVersion(0x0101020c)=(type 0x10)0x17
      A: android:targetSdkVersion(0x01010270)=(type 0x10)0x23
    E: uses-permission (line=8)
      A: android:name(0x01010003)="android.permission.INTERNET" (Raw: "android.permission.INTERNET")
    E: application (line=10)
      A: android:allowBackup(0x01010280)=(type 0x12)0x0
      A: android:usesCleartextTraffic(0x010104ec)=(type 0x12)0x0
      A: android:debuggable(0x0101000f)=(type 0x12)0x0
"""

VALID_PLAIN_XML = """<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="org.trazabilidad.trazabilidad_android_b">
  <uses-sdk android:minSdkVersion="23" android:targetSdkVersion="35" />
  <uses-permission android:name="android.permission.INTERNET" />
  <application android:allowBackup="false" android:usesCleartextTraffic="false" android:debuggable="false" />
</manifest>
"""


class TestAndroidReleaseVerifier(unittest.TestCase):
    def test_validate_api_origin_accepts_public_https_and_rejects_unsafe_targets(self) -> None:
        self.assertEqual(
            verifier.validate_api_origin("https://traza.cooperativa.pe"),
            "https://traza.cooperativa.pe",
        )
        self.assertEqual(
            verifier.validate_api_origin("https://api.traza.pe:8443/"),
            "https://api.traza.pe:8443",
        )

        invalid_origins = [
            "",
            "https://traza.pe /bad",
            "http://traza.cooperativa.pe",
            "https://user:pass@traza.cooperativa.pe",
            "https://traza.cooperativa.pe/api",
            "https://traza.cooperativa.pe?x=1",
            "https://localhost",
            "https://sub.localhost",
            "https://127.0.0.1",
            "https://10.0.2.2",
            "https://10.20.30.40",
            "https://172.16.5.4",
            "https://192.168.1.10",
            "https://169.254.1.1",
            "https://[::1]",
            "https://traza.example.test",
            "https://traza.local",
            "https://app.internal",
            "https://example.com",
            "https://intranet",
        ]
        for origin in invalid_origins:
            with self.subTest(origin=origin):
                with self.assertRaises(ValueError):
                    verifier.validate_api_origin(origin)

    def test_parse_and_assert_aapt2_and_plain_xml(self) -> None:
        summary = verifier.parse_aapt2_xmltree(VALID_AAPT2_TREE)
        self.assertEqual(summary.package, verifier.EXPECTED_APPLICATION_ID)
        self.assertEqual(summary.min_sdk, 23)
        self.assertIs(summary.uses_cleartext_traffic, False)
        self.assertIs(summary.allow_backup, False)
        self.assertIs(summary.debuggable, False)
        self.assertIsNone(summary.network_security_config)
        self.assertEqual(summary.permissions, ("android.permission.INTERNET",))
        verifier.assert_release_manifest_safe(summary, VALID_AAPT2_TREE, "APK:ok")

        plain_summary = verifier.parse_plain_manifest_xml(VALID_PLAIN_XML)
        verifier.assert_release_manifest_safe(plain_summary, VALID_PLAIN_XML, "XML:ok")

        with self.assertRaises(ValueError):
            verifier.parse_plain_manifest_xml("<manifest package='org.x' />")

    def test_assert_release_manifest_rejects_security_regressions(self) -> None:
        base = verifier.ManifestSummary(
            package=verifier.EXPECTED_APPLICATION_ID,
            min_sdk=23,
            uses_cleartext_traffic=False,
            debuggable=False,
            allow_backup=False,
            network_security_config=None,
            permissions=("android.permission.INTERNET",),
        )
        verifier.assert_release_manifest_safe(base, "clean", "ok")

        cases = [
            (verifier.ManifestSummary("org.wrong.app", 23, False, False, False, None, ("android.permission.INTERNET",)), "clean"),
            (verifier.ManifestSummary(verifier.EXPECTED_APPLICATION_ID, 21, False, False, False, None, ("android.permission.INTERNET",)), "clean"),
            (verifier.ManifestSummary(verifier.EXPECTED_APPLICATION_ID, 23, True, False, False, None, ("android.permission.INTERNET",)), "clean"),
            (verifier.ManifestSummary(verifier.EXPECTED_APPLICATION_ID, 23, False, True, False, None, ("android.permission.INTERNET",)), "clean"),
            (verifier.ManifestSummary(verifier.EXPECTED_APPLICATION_ID, 23, False, False, True, None, ("android.permission.INTERNET",)), "clean"),
            (verifier.ManifestSummary(verifier.EXPECTED_APPLICATION_ID, 23, False, False, False, "@xml/nsc", ("android.permission.INTERNET",)), "clean"),
            (verifier.ManifestSummary(verifier.EXPECTED_APPLICATION_ID, 23, False, False, False, None, ("android.permission.INTERNET", "android.permission.ACCESS_FINE_LOCATION")), "clean"),
            (base, "contains 10.0.2.2 debug host"),
        ]
        for summary, raw in cases:
            with self.assertRaises(ValueError):
                verifier.assert_release_manifest_safe(summary, raw, "bad")

    def test_verify_aab_proto_manifest_and_archive_hygiene(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            aab = tmp_path / "app-release.aab"
            with zipfile.ZipFile(aab, "w") as zf:
                zf.writestr("base/manifest/AndroidManifest.xml", _build_proto_manifest())
            summary = verifier.verify_aab(aab)
            self.assertEqual(summary.package, verifier.EXPECTED_APPLICATION_ID)
            self.assertEqual(summary.min_sdk, 23)
            self.assertIs(summary.uses_cleartext_traffic, False)

            bad_aab = tmp_path / "bad-cleartext.aab"
            with zipfile.ZipFile(bad_aab, "w") as zf:
                zf.writestr("base/manifest/AndroidManifest.xml", _build_proto_manifest(cleartext=True))
            with self.assertRaises(ValueError):
                verifier.verify_aab(bad_aab)

            leaked_sym_aab = tmp_path / "leaked-symbols.aab"
            with zipfile.ZipFile(leaked_sym_aab, "w") as zf:
                zf.writestr("base/manifest/AndroidManifest.xml", _build_proto_manifest())
                zf.writestr("base/assets/app.android-arm64.symbols", b"secret")
            with self.assertRaises(ValueError):
                verifier.verify_aab(leaked_sym_aab)

            leaked_nsc_apk = tmp_path / "leaked-nsc.apk"
            with zipfile.ZipFile(leaked_nsc_apk, "w") as zf:
                zf.writestr("AndroidManifest.xml", b"bin")
                zf.writestr("res/xml/network_security_config_debug.xml", b"debug")
            with self.assertRaises(ValueError):
                verifier.check_archive_hygiene(leaked_nsc_apk, "AndroidManifest.xml")

    def test_verify_apk_and_symbols_and_cli_entry(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            apk = tmp_path / "app-release.apk"
            with zipfile.ZipFile(apk, "w") as zf:
                zf.writestr("AndroidManifest.xml", b"placeholder")

            with self.assertRaises(ValueError):
                verifier.verify_apk(apk, aapt2="", apkanalyzer="")

            fake_proc = mock.Mock(stdout=VALID_AAPT2_TREE)
            with mock.patch.object(verifier.subprocess, "run", return_value=fake_proc):
                res = verifier.verify_apk(apk, aapt2="/fake/aapt2")
                self.assertEqual(res.min_sdk, 23)

            fake_xml_proc = mock.Mock(stdout=VALID_PLAIN_XML)
            with mock.patch.object(verifier.subprocess, "run", return_value=fake_xml_proc):
                res = verifier.verify_apk(apk, apkanalyzer="/fake/apkanalyzer")
                self.assertEqual(res.package, verifier.EXPECTED_APPLICATION_ID)

            mapping = tmp_path / "mapping.txt"
            sym_dir = tmp_path / "symbols"
            sym_dir.mkdir()
            mapping.write_text("org.trazabilidad.A -> a:\n", encoding="utf-8")
            (sym_dir / "app.android-arm64.symbols").write_bytes(b"\x7fELF")
            self.assertEqual(verifier.verify_symbols(mapping, sym_dir), ["app.android-arm64.symbols"])

            self.assertEqual(verifier.main(["validate-api-origin", "https://traza.cooperativa.pe"]), 0)
            self.assertEqual(verifier.main(["validate-api-origin", "https://192.168.1.5"]), 1)
            self.assertEqual(verifier.main(["verify-symbols", str(mapping), str(sym_dir)]), 0)
            self.assertEqual(verifier.main([]), 2)
            self.assertEqual(verifier.main(["unknown"]), 2)

            aab = tmp_path / "ok.aab"
            with zipfile.ZipFile(aab, "w") as zf:
                zf.writestr("base/manifest/AndroidManifest.xml", _build_proto_manifest())
            self.assertEqual(verifier.main(["verify-aab", str(aab)]), 0)
            with mock.patch.dict(os.environ, {"AAPT2": "/fake/aapt2"}, clear=False):
                with mock.patch.object(verifier.subprocess, "run", return_value=fake_proc):
                    self.assertEqual(verifier.main(["verify-apk", str(apk)]), 0)

    def test_debuggable_absent_vs_explicit_false_and_true_rejection(self) -> None:
        self.assertEqual(verifier.format_debuggable_status(None), "debuggable=absent; effective=false")
        self.assertEqual(verifier.format_debuggable_status(False), "debuggable=false")
        self.assertEqual(verifier.format_debuggable_status(True), "debuggable=true")

        absent_xml = """<manifest xmlns:android="http://schemas.android.com/apk/res/android"
            package="org.trazabilidad.trazabilidad_android_b">
          <uses-sdk android:minSdkVersion="24" />
          <uses-permission android:name="android.permission.INTERNET" />
          <application android:allowBackup="false" android:usesCleartextTraffic="false" />
        </manifest>"""
        absent_summary = verifier.parse_plain_manifest_xml(absent_xml)
        self.assertIsNone(absent_summary.debuggable)
        verifier.assert_release_manifest_safe(absent_summary, absent_xml, "XML:absent")
        self.assertIn("debuggable=absent; effective=false", verifier.format_manifest_summary(absent_summary))

        explicit_false_summary = verifier.parse_plain_manifest_xml(VALID_PLAIN_XML)
        self.assertIs(explicit_false_summary.debuggable, False)
        verifier.assert_release_manifest_safe(explicit_false_summary, VALID_PLAIN_XML, "XML:false")
        self.assertIn("debuggable=false", verifier.format_manifest_summary(explicit_false_summary))

        true_xml = VALID_PLAIN_XML.replace('debuggable="false"', 'debuggable="true"')
        true_summary = verifier.parse_plain_manifest_xml(true_xml)
        with self.assertRaises(ValueError):
            verifier.assert_release_manifest_safe(true_summary, true_xml, "XML:true")

        with tempfile.TemporaryDirectory() as tmp:
            aab_absent = Path(tmp) / "absent.aab"
            with zipfile.ZipFile(aab_absent, "w") as zf:
                zf.writestr("base/manifest/AndroidManifest.xml", _build_proto_manifest(debuggable=None))
            aab_summary = verifier.verify_aab(aab_absent)
            self.assertIsNone(aab_summary.debuggable)
            self.assertIn("debuggable=absent; effective=false", verifier.format_manifest_summary(aab_summary))

    def test_age_recipient_validation_and_encrypted_symbols_roundtrip(self) -> None:
        valid_recipient = "age1" + ("q" * 58)
        self.assertEqual(verifier.validate_age_recipient(valid_recipient), valid_recipient)
        self.assertEqual(verifier.main(["validate-age-recipient", valid_recipient]), 0)

        for bad in ["", "   ", "AGE-SECRET-KEY-1QQQQQQQQQQQQQQQQQQ", "age1short", "ssh-ed25519 AAAA"]:
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    verifier.validate_age_recipient(bad)

        def fake_age_run(cmd, **_kwargs):
            if "-r" in cmd:
                out_path = Path(cmd[cmd.index("-o") + 1])
                in_path = Path(cmd[-1])
                out_path.write_bytes(verifier.AGE_HEADER_PREFIX + in_path.read_bytes())
            elif "-d" in cmd:
                out_path = Path(cmd[cmd.index("-o") + 1])
                in_path = Path(cmd[-1])
                raw = in_path.read_bytes()
                self.assertTrue(raw.startswith(verifier.AGE_HEADER_PREFIX))
                out_path.write_bytes(raw[len(verifier.AGE_HEADER_PREFIX) :])
            return mock.Mock(returncode=0)

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            mapping = tmp_path / "mapping.txt"
            sym_dir = tmp_path / "symbols"
            upload_dir = tmp_path / "upload"
            identity = tmp_path / "synthetic.key"
            sym_dir.mkdir()
            mapping.write_text("org.trazabilidad.MainActivity -> a:\n", encoding="utf-8")
            (sym_dir / "app.android-arm64.symbols").write_bytes(b"\x7fELF-arm64")
            (sym_dir / "app.android-arm.symbols").write_bytes(b"\x7fELF-arm")
            identity.write_text("synthetic-only", encoding="utf-8")

            with mock.patch.object(verifier.subprocess, "run", side_effect=fake_age_run):
                enc, chk = verifier.package_and_encrypt_symbols(
                    mapping,
                    sym_dir,
                    upload_dir,
                    valid_recipient,
                    archive_name="android-release-symbols-test.tar.gz.age",
                )
                self.assertEqual(
                    verifier.assert_upload_dir_clean(upload_dir, allow_signed_binaries=False),
                    [
                        "android-release-symbols-test.tar.gz.age",
                        "android-release-symbols-test.tar.gz.age.sha256",
                    ],
                )
                recovered = verifier.verify_symbols_roundtrip(enc, chk, identity, mapping, sym_dir)
                self.assertEqual(
                    recovered,
                    ["mapping.txt", "symbols/app.android-arm.symbols", "symbols/app.android-arm64.symbols"],
                )

                # CLI subcommands for encrypt-symbols, verify-upload-dir, verify-symbols-roundtrip
                cli_upload = tmp_path / "cli-upload"
                with mock.patch.dict(os.environ, {"ANDROID_SYMBOLS_AGE_RECIPIENT": valid_recipient}, clear=False):
                    self.assertEqual(
                        verifier.main(["encrypt-symbols", str(mapping), str(sym_dir), str(cli_upload), "cli.tar.gz.age"]),
                        0,
                    )
                self.assertEqual(verifier.main(["verify-upload-dir", str(cli_upload)]), 0)
                self.assertEqual(
                    verifier.main([
                        "verify-symbols-roundtrip",
                        str(cli_upload / "cli.tar.gz.age"),
                        str(cli_upload / "cli.tar.gz.age.sha256"),
                        str(identity),
                        str(mapping),
                        str(sym_dir),
                    ]),
                    0,
                )

                # Tampered checksum must fail closed
                chk.write_text("0" * 64 + f"  {enc.name}\n", encoding="utf-8")
                with self.assertRaises(ValueError):
                    verifier.verify_symbols_roundtrip(enc, chk, identity, mapping, sym_dir)

            # Plaintext symbol in upload dir must fail closed
            (upload_dir / "mapping.txt").write_text("leaked", encoding="utf-8")
            with self.assertRaises(ValueError):
                verifier.assert_upload_dir_clean(upload_dir, allow_signed_binaries=False)

            # Signed distribution dir allows only apk/aab/SHA256SUMS.txt and rejects mapping/symbols
            dist_dir = tmp_path / "dist"
            dist_dir.mkdir()
            (dist_dir / "app-release.aab").write_bytes(b"aab")
            (dist_dir / "app-arm64-release.apk").write_bytes(b"apk")
            (dist_dir / "SHA256SUMS.txt").write_text("abc  app-release.aab\n", encoding="utf-8")
            self.assertEqual(verifier.main(["verify-upload-dir", str(dist_dir), "--allow-signed-binaries"]), 0)
            (dist_dir / "app.android-arm64.symbols").write_bytes(b"leak")
            with self.assertRaises(ValueError):
                verifier.assert_upload_dir_clean(dist_dir, allow_signed_binaries=True)

    def test_distribution_policy_defaults_false_and_workflow_guards(self) -> None:
        self.assertIs(verifier.resolve_distribution_policy(None), False)
        self.assertIs(verifier.resolve_distribution_policy(""), False)
        self.assertIs(verifier.resolve_distribution_policy("false"), False)
        self.assertIs(verifier.resolve_distribution_policy(False), False)
        self.assertIs(verifier.resolve_distribution_policy("true"), True)
        self.assertIs(verifier.resolve_distribution_policy(True), True)
        with self.assertRaises(ValueError):
            verifier.resolve_distribution_policy("yes")

        wf_text = (REPO_ROOT / ".github" / "workflows" / "android-release.yml").read_text(encoding="utf-8")
        self.assertIn("workflow_dispatch:", wf_text)
        self.assertIn("environment: android-release", wf_text)
        self.assertIn("publish_signed_artifacts:", wf_text)
        self.assertIn("default: false", wf_text)
        self.assertIn("ANDROID_SYMBOLS_AGE_RECIPIENT", wf_text)
        self.assertIn("android-release-symbols-encrypted-", wf_text)
        self.assertNotIn("android-release-symbols-private-", wf_text)


if __name__ == "__main__":
    unittest.main()
