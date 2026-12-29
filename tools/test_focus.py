import unittest
from unittest.mock import patch
import serve_ai as app

class Focus(unittest.TestCase):
    cues = [{'text':'문제','from':0,'to':1}, {'text':'해결','from':1,'to':2}]

    @patch('serve_ai.cli_text', return_value='{}')
    def test_focus(self, cli):
        app.claude_highlights(app.shorts_input({'focus':'  비용 절감 ','cues':self.cues}))
        data = cli.call_args.args[1]
        self.assertEqual(data['focus'],'비용 절감')
        self.assertEqual(data['cues'],app.timed_cues(self.cues))
        self.assertEqual(app.shorts_input(self.cues),data['cues'])

    def test_invalid(self):
        for value in [None,4,[],True,' ','가'*121]:
            with self.assertRaises(ValueError):
                app.shorts_input({'focus':value,'cues':self.cues})
        with self.assertRaises(ValueError):
            app.shorts_input({'focus':'topic','cues':self.cues,'extra':1})
