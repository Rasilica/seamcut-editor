import unittest
from unittest.mock import patch, MagicMock
import setup_ai as app

class Setup(unittest.TestCase):
    def test_cli(self):
        self.assertFalse(app.options([])['claude_proof'])
        self.assertFalse(app.options(['codex'])['claude_shorts'])
        self.assertTrue(app.options(['claude'])['claude_shorts'])

    @patch('setup_ai.Path.is_file',return_value=True)
    @patch('serve_ai.server')
    def test_local(self,server,files):
        with patch('sys.argv',['start','--basic','--no-open']), patch('shutil.which',return_value=None):
            app.main()
            server.assert_called_once_with(None,port=8766,whisper=None,language=None,faces=False,
                                           studio=[],claude_proof=False,claude_shorts=False)
            server.side_effect=OSError('busy')
            with self.assertRaises(SystemExit): app.main()

    @patch('setup_ai.HOME',MagicMock())
    @patch('subprocess.run')
    @patch('builtins.input',return_value='n')
    def test_decline(self,answer,run):
        app.HOME.__truediv__.return_value.is_file.return_value=False
        self.assertEqual(app.speech(),[])
        run.assert_not_called()

    @patch('setup_ai.HOME',MagicMock())
    @patch('subprocess.run')
    @patch('subprocess.check_output',return_value='/tmp/model')
    @patch('builtins.input',return_value='y')
    def test_install(self,answer,download,run):
        app.HOME.__truediv__.return_value.is_file.return_value=False
        app.HOME.__truediv__.return_value.exists.return_value=False
        with patch.dict('os.environ',{}):
            self.assertEqual(app.speech()[1:],['--whisper','/tmp/model'])
            self.assertEqual(run.call_count,3)
            download.assert_called_once()

class Capabilities(unittest.TestCase):
    def test_providers(self):
        import serve_ai, threading, urllib.request, json
        with serve_ai.server(None,port=0,studio=['codex']) as server:
            thread=threading.Thread(target=server.handle_request,daemon=True)
            thread.start()
            with urllib.request.urlopen(f'http://127.0.0.1:{server.server_port}/api/providers',timeout=3) as res:
                self.assertEqual(json.load(res),['codex'])
