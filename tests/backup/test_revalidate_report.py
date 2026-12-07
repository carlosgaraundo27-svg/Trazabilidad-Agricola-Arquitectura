import hashlib
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/backup'))
import revalidate_report
from snapshot_compare import ORIGINAL_CHECK, RESTORED_CHECK
from test_snapshot_compare import snapshot


def valid_proof():
    return {
        'status': 'isolated_check_verified',
        'outcomes': [{'case': i} for i in range(80)],
        'truthTable': {'equivalent': True, 'cases': 27},
        'changedConstraintDetected': True,
        'definitions': {
            'original': ORIGINAL_CHECK,
            'restored': RESTORED_CHECK,
        },
    }


class RevalidateReportTests(unittest.TestCase):
    def test_read_only_session_handshake_query_error_and_close(self):
        proc = MagicMock()
        proc.stdout = io.StringIO(
            json.dumps({'ready': {'version': 'PostgreSQL 18'}}) + '\n'
            + json.dumps({'rows': [['ok']]}) + '\n'
            + json.dumps({'error': 'read-only transaction'}) + '\n'
        )
        proc.stdin = io.StringIO()
        proc.wait.return_value = 0

        env = {
            'BACKUP_NODE': 'node',
            'BACKUP_SOURCE_URL': 'postgres://u:p@127.0.0.1:5432/src',
            'BACKUP_VERIFICATION_URL': 'postgres://u:p@127.0.0.1:5432/dst',
        }
        with patch.dict(os.environ, env, clear=False), \
             patch.object(revalidate_report.subprocess, 'Popen', return_value=proc) as popen:
            sess = revalidate_report.ReadOnlySession(source=True)
            self.assertEqual(sess.metadata, {'version': 'PostgreSQL 18'})
            self.assertEqual(popen.call_args.kwargs['env']['BACKUP_SOURCE_READ_ONLY'], 'yes')
            self.assertEqual(popen.call_args.kwargs['env']['BACKUP_VERIFICATION_URL'], env['BACKUP_SOURCE_URL'])
            self.assertEqual(sess.sql('SELECT 1'), [['ok']])
            with self.assertRaisesRegex(RuntimeError, 'Read-only query failed'):
                sess.sql('DELETE FROM lots')
            sess.close()

        bad_proc = MagicMock()
        bad_proc.stdout = io.StringIO('')
        with patch.dict(os.environ, env, clear=False), \
             patch.object(revalidate_report.subprocess, 'Popen', return_value=bad_proc):
            with self.assertRaisesRegex(RuntimeError, 'Read-only PostgreSQL connection failed'):
                revalidate_report.ReadOnlySession()

        fail_close = MagicMock()
        fail_close.stdout = io.StringIO(json.dumps({'ready': {}}) + '\n')
        fail_close.stdin = io.StringIO()
        fail_close.wait.return_value = 1
        with patch.dict(os.environ, env, clear=False), \
             patch.object(revalidate_report.subprocess, 'Popen', return_value=fail_close):
            s = revalidate_report.ReadOnlySession()
            with self.assertRaisesRegex(RuntimeError, 'Read-only bridge failed'):
                s.close()

    def _run_main(self, *, proof_override=None, report_override=None,
                  dump_bytes=b'dump-content', db_url='postgres://u:p@127.0.0.1:5432/restored_db',
                  source_snap=None, live_snap=None):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            priv = root / '.local' / 'backup-test'
            priv.mkdir(parents=True)
            dump_name = '20261201_abcdef012345.dump'
            dump_path = priv / dump_name
            dump_path.write_bytes(dump_bytes)
            sha = hashlib.sha256(dump_bytes).hexdigest()

            base_snap = snapshot(ORIGINAL_CHECK)
            src = source_snap if source_snap is not None else base_snap
            dst = live_snap if live_snap is not None else snapshot(RESTORED_CHECK)

            proof = valid_proof()
            if proof_override:
                proof.update(proof_override)
            proof_path = priv / 'proof.json'
            proof_path.write_text(json.dumps(proof), encoding='utf-8')

            report = {
                'pgDumpVersion': '18.1',
                'results': [{
                    'database': 'prod_db',
                    'restoredDatabase': 'restored_db',
                    'dump': dump_name,
                    'sha256': sha,
                    'bytes': len(dump_bytes),
                    'source': base_snap,
                }],
            }
            if report_override:
                report.update(report_override)
            report_path = priv / 'report.json'
            report_path.write_text(json.dumps(report), encoding='utf-8')
            out_path = priv / 'out.json'

            def fake_private_path(rel, existing=True, suffix=None):
                p = root / rel
                if existing and not p.exists():
                    raise ValueError('missing')
                return p

            fake_sessions = []

            class FakeReadOnlySession:
                def __init__(self, source=False):
                    self.source = source
                    self.metadata = {'role': 'source' if source else 'restored'}
                    self.closed = False
                    fake_sessions.append(self)

                def sql(self, query):
                    return []

                def close(self):
                    self.closed = True

            argv = [
                'revalidate_report.py',
                '--report', report_path.relative_to(root).as_posix(),
                '--proof', proof_path.relative_to(root).as_posix(),
                '--output', out_path.relative_to(root).as_posix(),
            ]
            with patch.object(revalidate_report, 'ROOT', root), \
                 patch.object(revalidate_report, 'private_path', side_effect=fake_private_path), \
                 patch.object(revalidate_report, 'ReadOnlySession', FakeReadOnlySession), \
                 patch.object(revalidate_report.Session, 'start'), \
                 patch.object(revalidate_report, 'fingerprint', side_effect=[src, dst]), \
                 patch.dict(os.environ, {'BACKUP_VERIFICATION_URL': db_url}, clear=False), \
                 patch.object(sys, 'argv', argv), \
                 patch('builtins.print'):
                revalidate_report.main()
            return json.loads(out_path.read_text(encoding='utf-8')), fake_sessions

    def test_main_verifies_restored_snapshot_and_closes_sessions(self):
        result, sessions = self._run_main()
        self.assertEqual(result['status'], 'restored_snapshot_verified')
        self.assertTrue(result['comparison']['matchesSnapshot'])
        self.assertTrue(result['comparison']['foreignKeysValid'])
        self.assertEqual(len(sessions), 2)
        self.assertTrue(all(s.closed for s in sessions))

    def test_main_fails_closed_on_invalid_proof_report_url_archive_or_drift(self):
        with self.assertRaisesRegex(ValueError, 'Missing isolated PostgreSQL evidence'):
            self._run_main(proof_override={'status': 'unverified'})
        with self.assertRaisesRegex(ValueError, 'single-database report'):
            self._run_main(report_override={'results': [{}, {}]})
        with self.assertRaisesRegex(ValueError, 'previously restored database'):
            self._run_main(db_url='postgres://u:p@127.0.0.1:5432/wrong_db')
        with self.assertRaisesRegex(ValueError, 'Invalid archive path'):
            self._run_main(report_override={'results': [{
                'database': 'prod_db', 'restoredDatabase': 'restored_db',
                'dump': '../escape.dump', 'sha256': '0' * 64, 'bytes': 1, 'source': snapshot(),
            }]})
        with self.assertRaisesRegex(ValueError, 'Archive integrity differs'):
            self._run_main(report_override={'results': [{
                'database': 'prod_db', 'restoredDatabase': 'restored_db',
                'dump': '20261201_abcdef012345.dump', 'sha256': '0' * 64, 'bytes': 12, 'source': snapshot(),
            }]})

        drifted = snapshot(ORIGINAL_CHECK)
        drifted['migrations'] = ['001', '999']
        with self.assertRaisesRegex(ValueError, 'Source data changed'):
            self._run_main(source_snap=drifted)

        with self.assertRaisesRegex(ValueError, 'Live restoration differs'):
            self._run_main(live_snap=snapshot('CHECK (false)'))


if __name__ == '__main__':
    unittest.main()
