import unittest
from unittest.mock import Mock, patch
import install


class ConnectorTest(unittest.TestCase):
    def test_reconnects_and_retains_result_until_acknowledged(self):
        core = Mock()
        core.poll.return_value = None
        task = {"id": "task-id", "path": "/v1/entityization", "method": "POST", "body": {}}
        result = {"id": "task-id", "status": 201, "body": {"entities": [], "relations": []}}
        calls = []

        def exchange(results, pairing_key):
            calls.append(list(results))
            if len(calls) == 1:
                return {"accepted": [], "tasks": [task]}
            if len(calls) == 2:
                raise OSError("network interrupted")
            core.poll.return_value = 0
            return {"accepted": ["task-id"], "tasks": []}

        with patch.object(install, "verify"), patch.object(install, "bridge_exchange", side_effect=exchange), \
             patch.object(install, "process_core_task", return_value=result) as process:
            install.supervise_bridge(core, "http://127.0.0.1:12345", "local-token", "01" * 32, "probe")
        self.assertEqual(calls, [[], [result], [result]])
        process.assert_called_once()

    def test_refuses_an_arbitrary_url_from_the_worker(self):
        with self.assertRaises(RuntimeError):
            install.process_core_task("http://127.0.0.1:12345", "token",
                                      {"id": "x", "method": "GET", "path": "/../../anything"})


if __name__ == "__main__":
    unittest.main()
