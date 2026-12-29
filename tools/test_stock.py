import unittest
from unittest.mock import patch
import stock

class Stock(unittest.TestCase):
    def test_host(self):
        for url in ['http://images.pexels.com/a','https://images.pexels.com@other.test/','file:///a']:
            with self.assertRaises(ValueError):
                stock.photo(url)

    @patch('stock.read', return_value=b'\xff\xd8\xffabc')
    def test_download(self, read):
        self.assertEqual(stock.photo('https://images.pexels.com/a'), b'\xff\xd8\xffabc')
        self.assertFalse(read.call_args.args[0].has_header('Authorization'))

    def test_credits(self):
        import json
        from tempfile import TemporaryDirectory
        item = dict(id=4, photographer='Example', url='https://www.pexels.com/photo/4',
                    src={'portrait':'https://images.pexels.com/demo'})
        responses = [json.dumps({'photos':[item]}).encode(), b'\xff\xd8\xffabc']
        with TemporaryDirectory() as folder, patch('stock.tempfile.mkdtemp', return_value=folder), patch('stock.read',side_effect=responses):
            result = stock.fetch(['딸기'], 'test')
            record, = json.loads((result/'credits.json').read_text())
            self.assertEqual(record['photographer'],'Example')
            self.assertEqual((result/record['file']).read_bytes(),responses[1])

    def test_video(self):
        import json
        item = dict(id=7,duration=10,user={'name':'Creator'},video_files=[
            dict(file_type='video/mp4',width=720,height=1280,link='https://videos.pexels.com/a.mp4')])
        body=json.dumps(dict(videos=[dict(item,id=5),item])).encode()
        with patch('stock.read',side_effect=[body,b'0000ftyp1234']) as read:
            data,credit=stock.video('berry',[5])
            self.assertEqual(credit,[7,'Creator'])
            self.assertFalse(read.call_args.args[0].has_header('Authorization'))
        item['video_files'][0]['link']='https://videos.pexels.com@evil.test/a'
        with patch('stock.read',return_value=json.dumps(dict(videos=[item])).encode()) as read:
            with self.assertRaises(ValueError): stock.video('berry',[])
            self.assertEqual(read.call_count,1)
