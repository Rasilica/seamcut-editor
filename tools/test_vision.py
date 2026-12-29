import unittest
from unittest.mock import patch
import serve_ai

class Vision(unittest.TestCase):
    def test_payload(self):
        data=dict(provider='claude', count=3, sheet='/9j/2Q==',
                  scenes=[dict(title='A',script='B',motion='bars')]*3)
        serve_ai.validate_match(data,['claude'])
        for changes in [dict(provider='codex'),dict(count=True),dict(count=61),
                        dict(sheet='not jpeg'),dict(scenes=[]),dict(path='/tmp')]:
            with self.assertRaises(ValueError):
                serve_ai.validate_match({**data,**changes},['claude'])

    @patch('serve_ai.cli_text')
    def test_indices(self,cli):
        data=dict(provider='claude',count=3,sheet='/9j/2Q==',scenes=[])
        cli.return_value='[3,1,2]'
        self.assertEqual(serve_ai.match(data),[3,1,2])
        for reply in ['[true,2,3]','[1,2,4]','[2,2,3]','[1]','[0,0,0]']:
            cli.return_value=reply
            with self.assertRaises(ValueError):
                serve_ai.match(data)

    @patch('serve_ai.subprocess.run')
    def test_cli_image(self,run):
        from pathlib import Path
        run.return_value.stdout='{"type":"init"}\n{"type":"result","result":"[3,1,2]"}'
        self.assertEqual(serve_ai.cli_text('test',[],300,'claude','/9j/2Q=='),'[3,1,2]')
        self.assertEqual(run.call_args.args[0].count('stream-json'),2)
        self.assertIn('/9j/2Q==',run.call_args.kwargs['input'])
        run.return_value.stdout='[3,1,2]'
        self.assertEqual(serve_ai.cli_text('test',[],300,'codex','/9j/2Q=='),'[3,1,2]')
        self.assertFalse(Path(run.call_args.args[0][-2]).exists())

    @patch('serve_ai.cli_text')
    def test_review(self,cli):
        data=dict(provider='claude',count=3,sheet='/9j/2Q==',review=True,
                  scenes=[dict(title='A',script='B',motion='bars')]*3)
        serve_ai.validate_match(data,['claude'])
        for ids in [[3,0,0],[0,0,0]]:
            cli.return_value=str(ids)
            self.assertEqual(serve_ai.match(data),ids)
            self.assertIn('keep',cli.call_args.args[0])
        with self.assertRaises(ValueError):
            serve_ai.validate_match({**data,'review':1},['claude'])
