"""Fail-closed verifier for TRAZA Android Release artifacts (APK, AAB, symbols, age, API_ORIGIN).

Standard-library only so it runs reproducibly on Ubuntu CI runners without extra pip packages.
"""

from __future__ import annotations

import hashlib
import ipaddress
import os
import re
import subprocess
import sys
import tarfile
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable
from urllib.parse import urlparse

EXPECTED_APPLICATION_ID = "org.trazabilidad.trazabilidad_android_b"
MIN_REQUIRED_SDK = 23
ALLOWED_PERMISSIONS = frozenset({"android.permission.INTERNET"})
FORBIDDEN_MANIFEST_PATTERNS = (
    "network_security_config",
    "localhost",
    "127.0.0.1",
    "10.0.2.2",
)
FORBIDDEN_TLDS = (".test", ".example", ".invalid", ".localhost", ".local", ".internal")
FORBIDDEN_EXACT_HOSTS = frozenset(
    {"localhost", "example.com", "example.org", "example.net"}
)
AGE_RECIPIENT_RE = re.compile(r"^age1[02-9ac-hj-np-z]{58}$")
AGE_HEADER_PREFIX = b"age-encryption.org/v1\n"
ALWAYS_FORBIDDEN_UPLOAD_SUFFIXES = (
    ".symbols",
    ".map.json",
    ".tar",
    ".tar.gz",
    ".jks",
    ".keystore",
    ".key",
)
ALWAYS_FORBIDDEN_UPLOAD_NAMES = frozenset({"mapping.txt", "key.properties"})


@dataclass(frozen=True)
class ManifestSummary:
    package: str | None
    min_sdk: int | None
    uses_cleartext_traffic: bool | None
    debuggable: bool | None
    allow_backup: bool | None
    network_security_config: str | None
    permissions: tuple[str, ...]


class _ManifestAccumulator:
    def __init__(self) -> None:
        self.package: str | None = None
        self.min_sdk: int | None = None
        self.uses_cleartext: bool | None = None
        self.debuggable: bool | None = None
        self.allow_backup: bool | None = None
        self.nsc: str | None = None
        self.permissions: list[str] = []

    def record(
        self,
        element: str,
        attr_name: str,
        str_val: str | None,
        bool_val: bool | None = None,
        int_val: int | None = None,
    ) -> None:
        if element == "manifest" and attr_name == "package":
            self.package = str_val
        elif element == "uses-sdk" and attr_name == "minSdkVersion":
            self.min_sdk = int_val if int_val is not None else _parse_int_token(str_val)
        elif element == "uses-permission" and attr_name == "name" and str_val:
            self.permissions.append(str_val)
        elif element == "application":
            self._record_application_attr(attr_name, str_val, bool_val)

    def _record_application_attr(
        self,
        attr_name: str,
        str_val: str | None,
        bool_val: bool | None,
    ) -> None:
        if attr_name == "usesCleartextTraffic":
            self.uses_cleartext = bool_val if bool_val is not None else _parse_bool_token(str_val)
        elif attr_name == "debuggable":
            self.debuggable = bool_val if bool_val is not None else _parse_bool_token(str_val)
        elif attr_name == "allowBackup":
            self.allow_backup = bool_val if bool_val is not None else _parse_bool_token(str_val)
        elif attr_name == "networkSecurityConfig":
            self.nsc = str_val or "present"

    def build(self) -> ManifestSummary:
        return ManifestSummary(
            package=self.package,
            min_sdk=self.min_sdk,
            uses_cleartext_traffic=self.uses_cleartext,
            debuggable=self.debuggable,
            allow_backup=self.allow_backup,
            network_security_config=self.nsc,
            permissions=tuple(self.permissions),
        )


def format_debuggable_status(debuggable: bool | None) -> str:
    """Distinguish explicit false from absent (Android effective default false)."""
    if debuggable is None:
        return "debuggable=absent; effective=false"
    return f"debuggable={'true' if debuggable else 'false'}"


def format_manifest_summary(summary: ManifestSummary) -> str:
    return (
        f"package={summary.package!r}, "
        f"min_sdk={summary.min_sdk!r}, "
        f"uses_cleartext_traffic={summary.uses_cleartext_traffic!r}, "
        f"{format_debuggable_status(summary.debuggable)}, "
        f"allow_backup={summary.allow_backup!r}, "
        f"network_security_config={summary.network_security_config!r}, "
        f"permissions={summary.permissions!r}"
    )


def _is_forbidden_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_reserved
        or ip.is_multicast
        or ip.is_unspecified
    )


def validate_api_origin(raw_origin: str) -> str:
    """Validate a production HTTPS API_ORIGIN (rejects localhost, private IPs, and test domains)."""
    origin = (raw_origin or "").strip()
    if not origin or any(ch.isspace() for ch in origin):
        raise ValueError("API_ORIGIN vacio o con espacios no permitidos.")
    parsed = urlparse(origin)
    if parsed.scheme != "https":
        raise ValueError("API_ORIGIN debe usar esquema https://.")
    if parsed.username or parsed.password:
        raise ValueError("API_ORIGIN no debe incluir credenciales.")
    if parsed.path not in ("", "/") or parsed.query or parsed.fragment or parsed.params:
        raise ValueError("API_ORIGIN debe ser solo origen (esquema + host [+ puerto]) sin ruta ni query.")
    host = (parsed.hostname or "").lower().rstrip(".")
    if not host:
        raise ValueError("API_ORIGIN sin host valido.")
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        ip = None
    if ip is not None:
        if _is_forbidden_ip(ip):
            raise ValueError(f"API_ORIGIN apunta a una IP no publica/prohibida: {host}")
    else:
        if host in FORBIDDEN_EXACT_HOSTS or any(host.endswith(suffix) for suffix in FORBIDDEN_TLDS):
            raise ValueError(f"API_ORIGIN apunta a un dominio local o sintetico prohibido: {host}")
        if "." not in host:
            raise ValueError(f"API_ORIGIN requiere un FQDN publico valido: {host}")
    return origin.rstrip("/")


def validate_age_recipient(raw_recipient: str) -> str:
    """Validate a public age recipient (`age1...`) and fail closed on private keys or empty values."""
    recipient = (raw_recipient or "").strip()
    if not recipient:
        raise ValueError("ANDROID_SYMBOLS_AGE_RECIPIENT ausente o vacio (fail-closed).")
    if recipient.upper().startswith("AGE-SECRET-KEY-"):
        raise ValueError(
            "ANDROID_SYMBOLS_AGE_RECIPIENT debe ser un destinatario publico age1..., nunca una identidad privada."
        )
    if not AGE_RECIPIENT_RE.match(recipient):
        raise ValueError("ANDROID_SYMBOLS_AGE_RECIPIENT no tiene formato publico age1... valido.")
    return recipient


def resolve_distribution_policy(raw_flag: str | bool | None) -> bool:
    """Resolve explicit `publish_signed_artifacts` workflow input (defaults strictly to False)."""
    if isinstance(raw_flag, bool):
        return raw_flag
    cleaned = (raw_flag or "").strip().lower()
    if cleaned in ("", "false"):
        return False
    if cleaned == "true":
        return True
    raise ValueError(f"publish_signed_artifacts invalido ({raw_flag!r}): use 'true' o 'false'.")


def sha256_file(file_path: Path) -> str:
    digest = hashlib.sha256()
    with file_path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def check_archive_hygiene(archive_path: Path, expected_manifest_entry: str) -> None:
    """Ensure packaged APK/AAB contains its manifest and no debug configs or symbol files."""
    if not archive_path.is_file() or archive_path.stat().st_size == 0:
        raise ValueError(f"Artefacto inexistente o vacio: {archive_path}")
    with zipfile.ZipFile(archive_path, "r") as zf:
        names = zf.namelist()
    if expected_manifest_entry not in names:
        raise ValueError(f"Manifiesto esperado ausente en {archive_path.name}: {expected_manifest_entry}")
    leaked_nsc = [n for n in names if "network_security_config" in n.lower()]
    if leaked_nsc:
        raise ValueError(f"network_security_config presente en artefacto Release: {leaked_nsc}")
    leaked_symbols = [
        n
        for n in names
        if n.lower().endswith(".symbols")
        or n.lower().endswith(".map.json")
        or os.path.basename(n).lower() == "mapping.txt"
    ]
    if leaked_symbols:
        raise ValueError(f"Simbolos o mapping.txt filtrados dentro del paquete: {leaked_symbols}")


def _parse_bool_token(raw: str | None) -> bool | None:
    if raw is None:
        return None
    cleaned = raw.strip().lower()
    if cleaned in ("false", "0x0") or cleaned.endswith(")0x0"):
        return False
    if cleaned in ("true", "0x1", "0xffffffff") or cleaned.endswith(")0xffffffff") or cleaned.endswith(")0x1"):
        return True
    return None


def _parse_int_token(raw: str | None) -> int | None:
    if raw is None:
        return None
    cleaned = raw.strip()
    match = re.search(r"0x([0-9a-fA-F]+)$", cleaned)
    if match:
        return int(match.group(1), 16)
    match_dec = re.search(r"(\d+)$", cleaned)
    if match_dec:
        return int(match_dec.group(1), 10)
    return None


def _strip_quoted(raw: str | None) -> str | None:
    if raw is None:
        return None
    match = re.search(r'"([^"]*)"', raw)
    return match.group(1) if match else raw.strip()


def parse_aapt2_xmltree(tree_text: str) -> ManifestSummary:
    """Parse `aapt2 dump xmltree <apk> --file AndroidManifest.xml` output."""
    acc = _ManifestAccumulator()
    current_element: str | None = None
    current_indent = -1

    for line in tree_text.splitlines():
        stripped = line.lstrip(" ")
        indent = len(line) - len(stripped)
        if stripped.startswith("E:"):
            m_elem = re.match(r"^E:\s+([A-Za-z0-9_.-]+)\b", stripped)
            current_element = m_elem.group(1) if m_elem else None
            current_indent = indent
            continue
        if not stripped.startswith("A:") or current_element is None or indent <= current_indent:
            continue
        m_attr = re.match(r"^A:\s+(?:[^=\s]+:)?([A-Za-z0-9_]+)(?:\([^)]*\))?=(.+)$", stripped)
        if not m_attr:
            continue
        attr_name, attr_val = m_attr.group(1), m_attr.group(2).strip()
        clean_str = _strip_quoted(attr_val) if attr_name in ("package", "name") else attr_val
        acc.record(current_element, attr_name, clean_str)

    return acc.build()


def parse_plain_manifest_xml(xml_text: str) -> ManifestSummary:
    """Parse plain XML manifest output from `apkanalyzer manifest print`."""
    ns = "{http://schemas.android.com/apk/res/android}"
    root = ET.fromstring(xml_text)
    app = root.find("application")
    if app is None:
        raise ValueError("Nodo <application> ausente en AndroidManifest.xml.")
    acc = _ManifestAccumulator()
    acc.record("manifest", "package", root.attrib.get("package"))
    uses_sdk = root.find("uses-sdk")
    if uses_sdk is not None:
        acc.record("uses-sdk", "minSdkVersion", uses_sdk.attrib.get(f"{ns}minSdkVersion"))
    for elem in root.findall("uses-permission"):
        acc.record("uses-permission", "name", elem.attrib.get(f"{ns}name"))
    for attr_name in ("usesCleartextTraffic", "debuggable", "allowBackup", "networkSecurityConfig"):
        if f"{ns}{attr_name}" in app.attrib:
            acc.record("application", attr_name, app.attrib.get(f"{ns}{attr_name}"))
    return acc.build()


def _read_varint(data: bytes, pos: int) -> tuple[int, int]:
    result = 0
    shift = 0
    while pos < len(data):
        byte = data[pos]
        pos += 1
        result |= (byte & 0x7F) << shift
        if not (byte & 0x80):
            return result, pos
        shift += 7
    raise ValueError("Varint protobuf truncado en AndroidManifest.xml de AAB.")


def _iter_proto_fields(data: bytes) -> Iterable[tuple[int, int, bytes | int]]:
    pos = 0
    length = len(data)
    while pos < length:
        tag, pos = _read_varint(data, pos)
        field_num = tag >> 3
        wire_type = tag & 0x07
        if wire_type == 0:
            val, pos = _read_varint(data, pos)
            yield field_num, wire_type, val
        elif wire_type == 1:
            if pos + 8 > length:
                raise ValueError("Campo fixed64 truncado en protobuf.")
            yield field_num, wire_type, data[pos : pos + 8]
            pos += 8
        elif wire_type == 2:
            size, pos = _read_varint(data, pos)
            if pos + size > length:
                raise ValueError("Campo length-delimited truncado en protobuf.")
            yield field_num, wire_type, data[pos : pos + size]
            pos += size
        elif wire_type == 5:
            if pos + 4 > length:
                raise ValueError("Campo fixed32 truncado en protobuf.")
            yield field_num, wire_type, data[pos : pos + 4]
            pos += 4
        else:
            raise ValueError(f"Wire type protobuf no soportado: {wire_type}")


def _decode_proto_primitive(prim_bytes: bytes) -> tuple[bool | None, int | None]:
    bool_val: bool | None = None
    int_val: int | None = None
    for fnum, wtype, val in _iter_proto_fields(prim_bytes):
        if wtype != 0 or not isinstance(val, int):
            continue
        if fnum == 9:
            bool_val = val != 0
        elif fnum in (6, 8):
            int_val = val
    return bool_val, int_val


def _decode_proto_item(item_bytes: bytes) -> tuple[bool | None, int | None]:
    for fnum, wtype, val in _iter_proto_fields(item_bytes):
        if fnum == 6 and wtype == 2 and isinstance(val, bytes):
            return _decode_proto_primitive(val)
    return None, None


def _decode_proto_attribute(attr_bytes: bytes) -> tuple[str, str, bool | None, int | None]:
    name = ""
    str_val = ""
    bool_val: bool | None = None
    int_val: int | None = None
    for fnum, wtype, val in _iter_proto_fields(attr_bytes):
        if fnum == 2 and wtype == 2 and isinstance(val, bytes):
            name = val.decode("utf-8", errors="replace")
        elif fnum == 3 and wtype == 2 and isinstance(val, bytes):
            str_val = val.decode("utf-8", errors="replace")
        elif fnum == 6 and wtype == 2 and isinstance(val, bytes):
            bool_val, int_val = _decode_proto_item(val)
    return name, str_val, bool_val, int_val


def parse_aab_proto_manifest(proto_bytes: bytes) -> tuple[ManifestSummary, str]:
    """Decode Android AAB `base/manifest/AndroidManifest.xml` (aapt.pb.XmlNode protobuf)."""
    acc = _ManifestAccumulator()
    observed_strings: list[str] = []

    def walk_node(node_bytes: bytes) -> None:
        for fnum, wtype, val in _iter_proto_fields(node_bytes):
            if fnum == 1 and wtype == 2 and isinstance(val, bytes):
                walk_element(val)

    def walk_element(elem_bytes: bytes) -> None:
        elem_name = ""
        attrs: list[tuple[str, str, bool | None, int | None]] = []
        children: list[bytes] = []
        for fnum, wtype, val in _iter_proto_fields(elem_bytes):
            if fnum == 3 and wtype == 2 and isinstance(val, bytes):
                elem_name = val.decode("utf-8", errors="replace")
            elif fnum == 4 and wtype == 2 and isinstance(val, bytes):
                attrs.append(_decode_proto_attribute(val))
            elif fnum == 5 and wtype == 2 and isinstance(val, bytes):
                children.append(val)
        for attr_name, str_val, bool_val, int_val in attrs:
            if str_val:
                observed_strings.append(str_val)
            acc.record(elem_name, attr_name, str_val, bool_val, int_val)
        for child in children:
            walk_node(child)

    walk_node(proto_bytes)
    return acc.build(), "\n".join(observed_strings)


def assert_release_manifest_safe(
    summary: ManifestSummary,
    raw_text: str,
    label: str,
) -> None:
    """Enforce fail-closed security invariants on a packaged Release manifest."""
    if summary.package != EXPECTED_APPLICATION_ID:
        raise ValueError(
            f"[{label}] applicationId invalido: esperado {EXPECTED_APPLICATION_ID!r}, obtenido {summary.package!r}"
        )
    if summary.min_sdk is None or summary.min_sdk < MIN_REQUIRED_SDK:
        raise ValueError(
            f"[{label}] minSdk debe ser >= {MIN_REQUIRED_SDK} para SessionVault, obtenido {summary.min_sdk!r}"
        )
    if summary.uses_cleartext_traffic is not False:
        raise ValueError(
            f"[{label}] usesCleartextTraffic debe ser false, obtenido {summary.uses_cleartext_traffic!r}"
        )
    if summary.debuggable is True:
        raise ValueError(f"[{label}] debuggable debe ser false o ausente (efectivo false), obtenido true")
    if summary.allow_backup is not False:
        raise ValueError(f"[{label}] allowBackup debe ser false, obtenido {summary.allow_backup!r}")
    if summary.network_security_config is not None:
        raise ValueError(
            f"[{label}] networkSecurityConfig no permitido en Release: {summary.network_security_config!r}"
        )
    unexpected_perms = [
        p
        for p in summary.permissions
        if p not in ALLOWED_PERMISSIONS and not p.startswith(f"{EXPECTED_APPLICATION_ID}.")
    ]
    if unexpected_perms:
        raise ValueError(f"[{label}] permisos inesperados en Release: {unexpected_perms}")
    lowered = raw_text.lower()
    for forbidden in FORBIDDEN_MANIFEST_PATTERNS:
        if forbidden in lowered:
            raise ValueError(f"[{label}] configuracion de depuracion/localhost detectada en manifiesto: {forbidden}")


def verify_apk(apk_path: Path, aapt2: str = "", apkanalyzer: str = "") -> ManifestSummary:
    check_archive_hygiene(apk_path, "AndroidManifest.xml")
    if aapt2:
        dump = subprocess.run(
            [aapt2, "dump", "xmltree", str(apk_path), "--file", "AndroidManifest.xml"],
            check=True,
            capture_output=True,
            text=True,
        ).stdout
        summary = parse_aapt2_xmltree(dump)
        assert_release_manifest_safe(summary, dump, f"APK:{apk_path.name}")
        return summary
    if apkanalyzer:
        xml_text = subprocess.run(
            [apkanalyzer, "manifest", "print", str(apk_path)],
            check=True,
            capture_output=True,
            text=True,
        ).stdout
        summary = parse_plain_manifest_xml(xml_text)
        assert_release_manifest_safe(summary, xml_text, f"APK:{apk_path.name}")
        return summary
    raise ValueError("No se encontro aapt2 ni apkanalyzer en el entorno (fallo cerrado).")


def verify_aab(aab_path: Path) -> ManifestSummary:
    check_archive_hygiene(aab_path, "base/manifest/AndroidManifest.xml")
    with zipfile.ZipFile(aab_path, "r") as zf:
        proto_bytes = zf.read("base/manifest/AndroidManifest.xml")
    summary, observed_text = parse_aab_proto_manifest(proto_bytes)
    assert_release_manifest_safe(summary, observed_text, f"AAB:{aab_path.name}")
    return summary


def verify_symbols(mapping_path: Path, symbols_dir: Path) -> list[str]:
    if not mapping_path.is_file() or mapping_path.stat().st_size == 0:
        raise ValueError(f"mapping.txt ausente o vacio: {mapping_path}")
    if not symbols_dir.is_dir():
        raise ValueError(f"Directorio de simbolos ausente: {symbols_dir}")
    symbol_files = sorted(
        p.name for p in symbols_dir.glob("app.android-*.symbols") if p.is_file() and p.stat().st_size > 0
    )
    if not symbol_files:
        raise ValueError(f"No se encontraron archivos app.android-*.symbols no vacios en {symbols_dir}")
    return symbol_files


def assert_upload_dir_clean(upload_dir: Path, *, allow_signed_binaries: bool = False) -> list[str]:
    """Ensure upload staging dir has no plaintext symbols, keys, or unexpected files."""
    if not upload_dir.is_dir():
        raise ValueError(f"Directorio de carga inexistente: {upload_dir}")
    files = sorted(p for p in upload_dir.rglob("*") if p.is_file())
    if not files:
        raise ValueError(f"Directorio de carga vacio: {upload_dir}")
    rel_names: list[str] = []
    for path in files:
        name_lower = path.name.lower()
        rel_names.append(path.relative_to(upload_dir).as_posix())
        if name_lower in ALWAYS_FORBIDDEN_UPLOAD_NAMES or any(
            name_lower.endswith(suf) for suf in ALWAYS_FORBIDDEN_UPLOAD_SUFFIXES
        ):
            raise ValueError(f"Archivo prohibido en directorio de carga: {path.name}")
        _assert_allowed_upload_file(path, name_lower, allow_signed_binaries)
    return rel_names


def _assert_allowed_upload_file(path: Path, name_lower: str, allow_signed_binaries: bool) -> None:
    if allow_signed_binaries:
        if not (name_lower.endswith(".aab") or name_lower.endswith(".apk") or path.name == "SHA256SUMS.txt"):
            raise ValueError(f"Archivo no permitido en paquete de distribucion firmada: {path.name}")
        return
    if name_lower.endswith(".tar.gz.age"):
        with path.open("rb") as handle:
            head = handle.read(len(AGE_HEADER_PREFIX))
        if head != AGE_HEADER_PREFIX:
            raise ValueError(f"Archivo .tar.gz.age sin cabecera age valida: {path.name}")
        return
    if name_lower.endswith(".sha256"):
        return
    raise ValueError(f"Archivo sin cifrar o no permitido en artefacto de simbolos: {path.name}")


def package_and_encrypt_symbols(
    mapping_path: Path,
    symbols_dir: Path,
    output_dir: Path,
    recipient: str,
    *,
    archive_name: str = "android-release-symbols.tar.gz.age",
    age_bin: str = "age",
) -> tuple[Path, Path]:
    """Bundle mapping.txt + Dart symbols into a temp tar.gz, encrypt with age, and write SHA-256."""
    validated_recipient = validate_age_recipient(recipient)
    if not archive_name.endswith(".tar.gz.age") or "/" in archive_name or "\\" in archive_name:
        raise ValueError(f"Nombre de archivo cifrado invalido: {archive_name!r}")
    symbol_files = verify_symbols(mapping_path, symbols_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    encrypted_path = output_dir / archive_name
    checksum_path = output_dir / f"{archive_name}.sha256"

    with tempfile.TemporaryDirectory(prefix="traza-symbols-pkg-") as tmp:
        tar_path = Path(tmp) / "symbols-bundle.tar.gz"
        with tarfile.open(tar_path, "w:gz") as tf:
            tf.add(mapping_path, arcname="mapping.txt")
            for sym_name in symbol_files:
                tf.add(symbols_dir / sym_name, arcname=f"symbols/{sym_name}")
        subprocess.run(
            [age_bin, "-r", validated_recipient, "-o", str(encrypted_path), str(tar_path)],
            check=True,
            capture_output=True,
        )

    if not encrypted_path.is_file() or encrypted_path.stat().st_size == 0:
        raise ValueError("El archivo cifrado .tar.gz.age no fue generado o esta vacio.")
    digest = sha256_file(encrypted_path)
    checksum_path.write_text(f"{digest}  {archive_name}\n", encoding="utf-8")
    assert_upload_dir_clean(output_dir, allow_signed_binaries=False)
    return encrypted_path, checksum_path


def _safe_extract_tar(tar_path: Path, dest_dir: Path) -> list[str]:
    extracted: list[str] = []
    dest_resolved = dest_dir.resolve()
    with tarfile.open(tar_path, "r:gz") as tf:
        for member in tf.getmembers():
            if not member.isfile():
                raise ValueError(f"Entrada no regular no permitida en tar.gz de simbolos: {member.name}")
            target = (dest_dir / member.name).resolve()
            if not target.is_relative_to(dest_resolved):
                raise ValueError(f"Path traversal detectado en tar.gz: {member.name}")
            target.parent.mkdir(parents=True, exist_ok=True)
            src = tf.extractfile(member)
            if src is None:
                raise ValueError(f"No se pudo leer entrada tar: {member.name}")
            target.write_bytes(src.read())
            extracted.append(member.name)
    return sorted(extracted)


def verify_symbols_roundtrip(
    encrypted_path: Path,
    checksum_path: Path,
    identity_path: Path,
    expected_mapping: Path,
    expected_symbols_dir: Path,
    *,
    age_bin: str = "age",
) -> list[str]:
    """Verify checksum, decrypt with synthetic age identity, and compare recovered symbols byte-for-byte."""
    checksum_line = checksum_path.read_text(encoding="utf-8").strip()
    parts = checksum_line.split()
    if len(parts) < 2:
        raise ValueError("Archivo de checksum .sha256 invalido.")
    expected_digest, recorded_name = parts[0], parts[-1]
    if recorded_name != encrypted_path.name:
        raise ValueError(f"Nombre en checksum ({recorded_name}) no coincide con {encrypted_path.name}.")
    actual_digest = sha256_file(encrypted_path)
    if actual_digest != expected_digest:
        raise ValueError("SHA-256 del paquete cifrado no coincide con el checksum registrado.")

    expected_symbol_files = verify_symbols(expected_mapping, expected_symbols_dir)
    with tempfile.TemporaryDirectory(prefix="traza-symbols-verify-") as tmp:
        tmp_path = Path(tmp)
        decrypted_tar = tmp_path / "decrypted.tar.gz"
        extract_dir = tmp_path / "extracted"
        extract_dir.mkdir()
        subprocess.run(
            [age_bin, "-d", "-i", str(identity_path), "-o", str(decrypted_tar), str(encrypted_path)],
            check=True,
            capture_output=True,
        )
        extracted = _safe_extract_tar(decrypted_tar, extract_dir)
        expected_entries = sorted(["mapping.txt", *(f"symbols/{name}" for name in expected_symbol_files)])
        if extracted != expected_entries:
            raise ValueError(f"Contenido recuperado difiere del esperado: {extracted} != {expected_entries}")
        if sha256_file(extract_dir / "mapping.txt") != sha256_file(expected_mapping):
            raise ValueError("mapping.txt recuperado no coincide con el original.")
        for sym_name in expected_symbol_files:
            if sha256_file(extract_dir / "symbols" / sym_name) != sha256_file(expected_symbols_dir / sym_name):
                raise ValueError(f"Simbolo recuperado {sym_name} no coincide con el original.")
    return expected_entries


def _run_cli_command(cmd: str, args: list[str]) -> int:
    if cmd == "validate-api-origin" and len(args) == 2:
        origin = validate_api_origin(args[1])
        print(f"OK: API_ORIGIN valido para Release ({origin}).")
        return 0
    if cmd == "validate-age-recipient" and len(args) == 2:
        validate_age_recipient(args[1])
        print("OK: ANDROID_SYMBOLS_AGE_RECIPIENT tiene formato publico age1... valido.")
        return 0
    if cmd == "verify-apk" and len(args) == 2:
        summary = verify_apk(
            Path(args[1]),
            aapt2=os.environ.get("AAPT2", "").strip(),
            apkanalyzer=os.environ.get("APKANALYZER", "").strip(),
        )
        print(f"OK: APK Release validado ({format_manifest_summary(summary)}).")
        return 0
    if cmd == "verify-aab" and len(args) == 2:
        summary = verify_aab(Path(args[1]))
        print(f"OK: AAB Release validado ({format_manifest_summary(summary)}).")
        return 0
    if cmd == "verify-symbols" and len(args) == 3:
        files = verify_symbols(Path(args[1]), Path(args[2]))
        print(f"OK: mapping.txt y {len(files)} archivo(s) de simbolos Dart verificados: {', '.join(files)}.")
        return 0
    if cmd == "encrypt-symbols" and len(args) in (4, 5):
        archive_name = args[4] if len(args) == 5 else "android-release-symbols.tar.gz.age"
        enc, chk = package_and_encrypt_symbols(
            Path(args[1]),
            Path(args[2]),
            Path(args[3]),
            os.environ.get("ANDROID_SYMBOLS_AGE_RECIPIENT", ""),
            archive_name=archive_name,
        )
        print(f"OK: simbolos cifrados con age en {enc.name} (checksum {chk.name}).")
        return 0
    if cmd == "verify-upload-dir" and len(args) in (2, 3):
        allow_signed = len(args) == 3 and args[2] == "--allow-signed-binaries"
        files = assert_upload_dir_clean(Path(args[1]), allow_signed_binaries=allow_signed)
        print(f"OK: directorio de carga verificado ({len(files)} archivo(s): {', '.join(files)}).")
        return 0
    if cmd == "verify-symbols-roundtrip" and len(args) == 6:
        entries = verify_symbols_roundtrip(
            Path(args[1]), Path(args[2]), Path(args[3]), Path(args[4]), Path(args[5])
        )
        print(f"OK: descifrado age y SHA-256 verificados para {len(entries)} archivo(s) recuperados.")
        return 0
    print(f"Argumentos invalidos para subcomando: {cmd}", file=sys.stderr)
    return 2


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if not args:
        print(
            "Uso: verify_release_artifacts.py <validate-api-origin|validate-age-recipient|verify-apk|"
            "verify-aab|verify-symbols|encrypt-symbols|verify-upload-dir|verify-symbols-roundtrip> ...",
            file=sys.stderr,
        )
        return 2
    try:
        return _run_cli_command(args[0], args)
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
