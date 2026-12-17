import os
import unittest
from unittest.mock import call, patch

import develop


class DevelopReleaseTests(unittest.TestCase):
    def test_scope(self):
        for paths, expected in [
            (['docs/a.md', 'tests/fixtures/01D.png'], []),
            (['apps/api/src/app.ts'], ['api']),
            (['apps/h5/app/page.tsx'], ['h5']),
            (['poc/card-detail/fonts/file.otf', 'poc/experiment/package.json'], []),
            (['apps/h5/app/VT323-Regular.ttf'], ['h5']),
            (['DESIGN.md'], ['api', 'h5']),
            (['supabase/migrations/001.sql'], ['api']),
            (['packages/contracts/player.json'], ['api', 'h5']),
            (['new-build-config'], ['api', 'h5']),
        ]:
            self.assertEqual([a for a in develop.APPS if develop.affected(paths, a)], expected)

    def test_upload_uses_committed_files_only(self):
        files = develop.bundle(develop.command('git', 'rev-parse', 'HEAD'), 'api')
        names = {f['file'] for f in files}
        self.assertIn('apps/api/public/revision.json', names)
        self.assertIn('apps/api/nitro.config.ts', names)
        self.assertIn('package-lock.json', names)
        self.assertFalse(any(f.startswith(('docs/', '.github/', 'tests/', 'poc/')) for f in names))

    def simulate(self, *, smoke=True, build=True, stale=False):
        active = {a: ('old-' + a, 'before') for a in develop.APPS}
        changes = []

        def assign(app, deployment):
            changes.append((app, deployment))
            active[app] = (deployment, 'after' if deployment.startswith('new') else 'before')

        def candidate(app, sha):
            if not build and app == 'h5':
                raise RuntimeError('failed build')
            return 'new-' + app

        with patch.multiple(develop, live=active.get, assign=assign,
                            host=lambda a: a, candidate=candidate,
                            needs_build=lambda *_: True), \
                patch.object(develop, 'check_head', side_effect=[None, RuntimeError()] if stale else None), \
                patch.object(develop, 'wait_for_revision') as verify, \
                patch('develop.subprocess.run', side_effect=None if smoke else RuntimeError('smoke')), \
                patch.dict(os.environ, {}, clear=True):
            if not smoke or not build or stale:
                with self.assertRaises(RuntimeError):
                    develop.release('after')
            else:
                develop.release('after')
        return changes, verify.call_args_list

    def test_failure_before_switch(self):
        self.assertEqual(self.simulate(build=False)[0], [])
        self.assertEqual(self.simulate(stale=True)[0], [])

    def test_api_first_and_rollback_in_reverse_order(self):
        self.assertEqual(self.simulate()[0], [('api', 'new-api'), ('h5', 'new-h5')])
        changes, verified = self.simulate(smoke=False)
        self.assertEqual(changes, [('api', 'new-api'), ('h5', 'new-h5'),
                                   ('h5', 'old-h5'), ('api', 'old-api')])
        self.assertEqual(verified[-2:], [call('h5', 'h5', 'before'), call('api', 'api', 'before')])
