"""No Google session or network required."""

import unittest
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import gmail_sync


class GmailHelper(unittest.TestCase):
    def test_query_and_projection(self):
        calls = []

        class Fake:
            status_code = 200

            def get(self, path, params, timeout, allow_redirects):
                calls.append((path, params, allow_redirects))
                return self

            def json(self):
                if len(calls) == 1:
                    return {
                        "messages": [{"id": "123"}, {"id": "456"}, {"id": "../bad"}],
                        "nextPageToken": "token",
                    }
                return {
                    "snippet": "Email &amp; test",
                    "internalDate": "1760000000000",
                    "payload": {
                        "headers": [
                            {"name": "From", "value": "private@example.org"},
                            {"name": "Subject", "value": "Interview invitation"},
                        ]
                    },
                }

        results, more = gmail_sync.collect(Fake(), {"456"})
        self.assertTrue(more)
        self.assertEqual(len(calls), 2)
        self.assertIn("label:ApplyPilot", calls[0][1]["q"])
        self.assertTrue(calls[1][0].endswith("/123"))
        self.assertFalse(calls[1][2])
        self.assertEqual(results[0]["subject"], "Interview invitation")
        self.assertEqual(results[0]["snippet"], "Email & test")
        self.assertNotIn("private", str(results))


if __name__ == "__main__":
    unittest.main()
