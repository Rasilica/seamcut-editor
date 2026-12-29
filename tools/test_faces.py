import unittest
from unittest.mock import patch

import serve_ai

try:
    import cv2
    import numpy as np
except ImportError:
    cv2 = None


@unittest.skipUnless(cv2, 'requires the optional face helper')
class FaceTracking(unittest.TestCase):
    def track(self, changes, cuts=(), voice=None):
        frames = []
        for left, right, brightness in changes:
            frame = np.full((224, 224), brightness, dtype=np.uint8)
            frame[100:112, 44:76] += left
            frame[92:101, 152:176] += right
            frames.append(frame)
        with patch.object(cv2, 'CascadeClassifier') as detector:
            detector.return_value.detectMultiScale.return_value = [(20, 46, 80, 80), (134, 51, 60, 60)]
            return [round(x * 224) for x in serve_ai.centers(np.stack(frames).tobytes(), cuts, voice)]

    def test_switch_and_hold_then_switch_back(self):
        self.assertEqual(self.track([(0, x, 40) for x in (0, 100, 0, 0)] +
                                    [(100, 0, 40), (0, 0, 40)]), [60, 60, 164, 164, 164, 60])

    def test_ignore_light_changes_ties_and_one_motion(self):
        self.assertEqual(self.track([(0, 0, 40), (0, 0, 100), (0, 0, 40),
                                     (100, 100, 40), (0, 0, 40), (0, 100, 40)]), [60] * 6)

    def test_cut_resets_pending_and_selected_subject(self):
        frames = [(0, x, 40) for x in (0, 100, 0, 100, 0, 100)]
        self.assertEqual(self.track(frames, [2, 5]), [60, 60, 60, 60, 164, 60])

    def test_silence_breaks_motion_streak(self):
        frames = [(0, x, 40) for x in (0, 100, 0, 100, 0)]
        self.assertEqual(self.track(frames, voice='11011'), [60, 60, 60, 60, 164])
        self.assertEqual(self.track(frames, voice='00000'), [60] * 5)


class FaceRequest(unittest.TestCase):
    def test_optional_binary_voice_mask_matches_frame_count(self):
        from http.client import HTTPConnection
        from threading import Thread
        with serve_ai.server(None, 0, faces=True) as http, patch.object(
                serve_ai, 'centers', return_value=[None, None]) as detect:
            Thread(target=http.serve_forever, daemon=True).start()
            host = '127.0.0.1:%d' % http.server_port
            try:
                for mask, status in [('1', 400), ('1x', 400), ('01', 200), (None, 200)]:
                    headers = {'Origin': 'http://' + host, 'Content-Type': 'application/octet-stream'}
                    if mask is not None:
                        headers['X-Face-Voice'] = mask
                    client = HTTPConnection(host, timeout=5)
                    try:
                        client.request('POST', '/api/faces', bytes(2*224*224), headers)
                        self.assertEqual(client.getresponse().status, status)
                    finally:
                        client.close()
                self.assertEqual([call.args[2] for call in detect.call_args_list], ['01', None])
            finally:
                http.shutdown()
