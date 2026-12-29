import unittest
from unittest.mock import patch
import serve_ai

class Studio(unittest.TestCase):
    @patch('serve_ai.cli_text',return_value='[{"title":"단면","script":"뭐가 보이나요?","motion":"bars","shape":"rings"}]')
    def test_extra_shape(self, cli):
        scene, = serve_ai.storyboard(dict(replace=1,provider='claude'))
        self.assertTrue(serve_ai.valid_scene(scene))
        self.assertEqual(scene['motion'],'bars')

    def test_delivery_input(self):
        request=dict(provider='claude',lines=['진짜 딸기야?', '정답은 토마토!', '그냥 쉬어요.'])
        serve_ai.validate_delivery(request,['claude'])
        for bad in [dict(provider='codex'),dict(lines=['a']*2),dict(lines=['a']*2+[' '*5]),
                    dict(lines=['a']*2+['x'*61]),dict(media='file')]:
            with self.assertRaises(ValueError):
                serve_ai.validate_delivery({**request,**bad},['claude'])
