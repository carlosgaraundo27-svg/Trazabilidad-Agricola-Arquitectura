import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/backup'))
import restore_docker
from test_snapshot_compare import snapshot
from snapshot_compare import RESTORED_CHECK


class RestoreGuard(unittest.TestCase):
    def test_supported_commands_use_only_the_fixed_grammar(self):
        commands = [['inspect', 'container'],
                    ['image', 'inspect', 'sha256:' + 'a' * 64],
                    ['exec', 'container', 'pg_dump', '--version'],
                    ['exec', '-i', 'container', 'pg_restore', '--list'],
                    ['exec', 'container', 'pg_dump', '-U', 'demo', '-d', 'fixture', '--format=custom', '--snapshot=A-B-1'],
                    ['exec', 'container', 'createdb', '-U', 'demo', '-T', 'template0', '--', 'recovery_restore_20261119_110302_a7612a0f41'],
                    ['exec', '-i', 'container', 'pg_restore', '-U', 'demo', '-d', 'fixture', '--no-owner', '--no-privileges', '--exit-on-error', '--single-transaction']]
        for query in restore_docker.METADATA_QUERIES:
            commands.append(['exec', 'container', 'psql', '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-U', 'demo', '-d', 'postgres', '-c', query])
        for command in commands:
            self.assertEqual(restore_docker.command_arguments(command), command)

    def test_session_and_run_reject_option_injection_before_any_process(self):
        with patch.object(restore_docker.subprocess, 'Popen') as popen, \
             patch.object(restore_docker.subprocess, 'run') as run:
            for container, user, database in [('container', '--help', 'fixture'),
                                               ('container', 'demo', 'postgres://other/db'),
                                               ('--privileged', 'demo', 'fixture')]:
                with self.subTest(user=user), self.assertRaises(ValueError):
                    restore_docker.Session(container, user, database, Path('never-created.log'))
            with self.assertRaises(ValueError):
                restore_docker.run(['exec', 'container', 'psql', '-U', '--help', '-d', 'fixture'])
            popen.assert_not_called()
            run.assert_not_called()

    def test_run_rejects_unapproved_tool_flags_and_sql(self):
        with patch.object(restore_docker.subprocess, 'run') as run:
            for tail in [['psql', '--output=/tmp/forbidden'],
                         ['psql', '-U', 'demo', '-d', 'fixture', '-c', '\\! whoami'],
                         ['pg_dump', '-U', 'demo', '-d', 'fixture', '--file=/tmp/forbidden'],
                         ['createdb', '-U', 'demo', '-T', 'other', '--', 'fixture'],
                         ['pg_dump', '-U', 'demo', '-d', 'fixture', '--format=custom', '--snapshot=bad']]:
                with self.subTest(tail=tail), self.assertRaises(ValueError):
                    restore_docker.run(['exec', 'container', *tail])
            run.assert_not_called()

    def exercise(self, restored):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            docker = root / 'docker.exe'
            docker.write_bytes(b'not executed')
            def run(args, *, data=None, stdout=None, timeout=120):
                if stdout is not None:
                    stdout.write(b'synthetic archive, not a database backup')
                    return None
                if args[0] == 'inspect':
                    return json.dumps([{'State': {'Running': True}, 'Image': 'fixture', 'Mounts': []}]).encode()
                sql = args[-1]
                if 'system_identifier' in sql:
                    return b'7707318725026357291'
                if 'rolsuper' in sql:
                    return b't'
                if 'datallowconn' in sql:
                    return b'fixture'
                if 'count(*) FROM pg_database' in sql:
                    return b'0'
                return b'synthetic tool output'
            with patch.object(restore_docker, 'ROOT', root), \
                 patch.object(restore_docker, 'DOCKER', docker), \
                 patch.object(restore_docker, 'run', side_effect=run), \
                 patch.object(restore_docker, 'official_postgres_image', return_value={'testDouble': True}), \
                 patch.object(restore_docker.subprocess, 'run', return_value=MagicMock(stdout=b'Valid')), \
                 patch.object(restore_docker, 'Session') as session, \
                 patch.object(restore_docker, 'fingerprint', side_effect=[snapshot(), restored]), \
                 patch('builtins.print'), \
                 patch.object(sys, 'argv', ['restore_docker.py', '--source-container', 'test', '--database', 'fixture', '--execute']):
                session.return_value.sql.return_value = ['A-B-1']
                error = None
                try:
                    restore_docker.main()
                except RuntimeError as exc:
                    error = exc
                report = json.loads(next(root.glob('datos-logicos_*/resultado.json')).read_text())
                return error, report

    def test_actual_helper_stops_and_preserves_failed_report(self):
        error, report = self.exercise(snapshot('CHECK (true)'))
        self.assertIsNotNone(error)
        self.assertEqual(report['results'][0]['status'], 'failed_validation')
        self.assertFalse(report['results'][0]['matchesSnapshot'])
        self.assertIn('error', report)

    def test_actual_helper_records_raw_and_limited_semantic_comparison(self):
        error, report = self.exercise(snapshot(RESTORED_CHECK))
        self.assertIsNone(error)
        result = report['results'][0]
        self.assertEqual(result['status'], 'restored_and_verified')
        self.assertFalse(result['rawMatchesSnapshot'])
        self.assertTrue(result['matchesSnapshot'])
        self.assertEqual(len(result['representationDifferences']), 1)

    def test_image_without_official_digest_is_not_reported_as_verified(self):
        with patch.object(restore_docker, 'run', return_value=b'[{"RepoDigests":[]}]'):
            with self.assertRaisesRegex(RuntimeError, 'No official postgres repository digest'):
                restore_docker.official_postgres_image('unverified')

    def test_command_arguments_and_run_reject_invalid_digests_ops_and_nonzero_exit(self):
        with self.assertRaisesRegex(ValueError, 'Invalid image config digest'):
            restore_docker.command_arguments(['image', 'inspect', 'not-a-digest'])
        with self.assertRaisesRegex(ValueError, 'Unsupported Docker operation'):
            restore_docker.command_arguments(['rm', '-f', 'container'])
        with self.assertRaisesRegex(ValueError, 'Unsupported container command'):
            restore_docker.command_arguments(['exec', 'container', 'bash'])
        failed = MagicMock(returncode=1, stdout=b'', stderr=b'boom')
        with patch.object(restore_docker.subprocess, 'run', return_value=failed):
            with self.assertRaisesRegex(RuntimeError, 'Docker command failed'):
                restore_docker.run(['inspect', 'container'])
        ok = MagicMock(returncode=0, stdout=b'ok', stderr=b'')
        with patch.object(restore_docker.subprocess, 'run', return_value=ok):
            self.assertEqual(restore_docker.run(['inspect', 'container']), b'ok')


if __name__ == '__main__':
    unittest.main()
