import unittest
from unittest.mock import patch
import serve_ai


class Effects(unittest.TestCase):
    def test_request(self):
        data = dict(provider='codex', prompt='a'*500)
        serve_ai.validate_effects(data, ['codex'])
        for change in [dict(provider='claude'), dict(prompt=' '), dict(prompt='a'*501), dict(file='x')]:
            with self.assertRaises(ValueError):
                serve_ai.validate_effects({**data, **change}, ['codex'])
        with patch.object(serve_ai, 'cli_text', return_value='{"track":2,"volume":30}') as cli:
            self.assertEqual(serve_ai.effects(data), dict(track=2, volume=30))
            self.assertEqual(cli.call_args.args[1::2], (data['prompt'], 'codex'))
