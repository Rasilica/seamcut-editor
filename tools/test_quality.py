import unittest
from unittest.mock import patch
import serve_ai

class Quality(unittest.TestCase):
    def test_request(self):
        data=dict(provider='claude',language='ko',sheet='/9j/2Q==',frames=[72,144,144],
                  scenes=[dict(title='A',script='B',motion='bars')]*3)
        serve_ai.validate_quality(data,['claude'])
        for bad in [dict(language='xx'),dict(frames=[True,159,200]),dict(frames=[120]*2),
                    dict(frames=[120,120,121]),dict(sheet='bad'),dict(path='x'),dict(provider='codex')]:
            with self.assertRaises(ValueError):
                serve_ai.validate_quality({**data,**bad},['claude'])

    @patch('serve_ai.cli_text')
    def test_report(self,cli):
        data=dict(provider='claude',language='ko',sheet='/9j/2Q==',frames=[120]*3,scenes=[])
        cli.return_value='["짧게","교체","대비",""]'
        self.assertEqual(serve_ai.quality(data),['짧게','교체','대비',''])
        for reply in ['[]','["",false,"",""]','["","","","'+('x'*241)+'"]']:
            cli.return_value=reply
            with self.assertRaises(ValueError):
                serve_ai.quality(data)

    @patch('serve_ai.cli_text')
    def test_pair(self,cli):
        before=dict(frames=[120]*3,scenes=[dict(title='A',script='B',motion='bars')]*3)
        data=dict(provider='claude',language='ko',sheet='/9j/2Q==',before=before,**before)
        serve_ai.validate_quality(data,['claude'])
        serve_ai.validate_quality(dict(data,mood='차분하게'),['claude'])
        for mood in ['',None,True,'x'*121]:
            with self.assertRaises(ValueError):
                serve_ai.validate_quality(dict(data,mood=mood),['claude'])
        cli.return_value='["tie","비슷함"]'
        serve_ai.quality(dict(data,mood='차분하게'))
        self.assertEqual(cli.call_args.args[1]['mood'],'차분하게')
        for bad in [None,{},dict(before=before,**before),dict(before,frames=[0,180,180])]:
            with self.assertRaises(ValueError):
                serve_ai.validate_quality(dict(data,before=bad),['claude'])
        for choice in ['before','after','tie']:
            cli.return_value='["'+choice+'","장면 2"]'
            self.assertEqual(serve_ai.quality(data),[choice,'장면 2'])
            self.assertEqual(cli.call_args.args[1],dict(before=before,after=before))
        for bad in ['["other","why"]','["tie"," "]','["before",4]','["","","",""]']:
            cli.return_value=bad
            with self.assertRaises(ValueError):
                serve_ai.quality(data)
