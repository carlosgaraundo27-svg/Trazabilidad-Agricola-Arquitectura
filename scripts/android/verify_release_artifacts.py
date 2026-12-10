"""Fail-closed verifier for TRAZA Android Release artifacts (APK, AAB, symbols, API_ORIGIN).

Standard-library only so it runs reproducibly on Ubuntu CI runners without extra pip packages.
"""

from __future__ import annotations

import ipaddress
import os
import re
import subprocess
import sys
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
        raise ValueError(f"[{label}] debuggable debe ser false/ausente, obtenido true")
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


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if not args:
        print("Uso: verify_release_artifacts.py <validate-api-origin|verify-apk|verify-aab|verify-symbols> ...", file=sys.stderr)
        return 2
    cmd = args[0]
    try:
        if cmd == "validate-api-origin" and len(args) == 2:
            origin = validate_api_origin(args[1])
            print(f"OK: API_ORIGIN valido para Release ({origin}).")
            return 0
        if cmd == "verify-apk" and len(args) == 2:
            summary = verify_apk(
                Path(args[1]),
                aapt2=os.environ.get("AAPT2", "").strip(),
                apkanalyzer=os.environ.get("APKANALYZER", "").strip(),
            )
            print(f"OK: APK Release validado ({summary}).")
            return 0
        if cmd == "verify-aab" and len(args) == 2:
            summary = verify_aab(Path(args[1]))
            print(f"OK: AAB Release validado ({summary}).")
            return 0
        if cmd == "verify-symbols" and len(args) == 3:
            files = verify_symbols(Path(args[1]), Path(args[2]))
            print(f"OK: mapping.txt y {len(files)} archivo(s) de simbolos Dart verificados: {', '.join(files)}.")
            return 0
        print(f"Argumentos invalidos para subcomando: {cmd}", file=sys.stderr)
        return 2
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
