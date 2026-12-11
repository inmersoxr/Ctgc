import contextlib
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import install


class SupervisorTest(unittest.TestCase):
    def test_restarts_tunnel_without_stopping_core_and_pairs_replacement(self):
        core, first_tunnel, second_tunnel = (Mock() for _ in range(3))
        core.poll.return_value = None
        first_tunnel.poll.return_value = 1
        second_tunnel.poll.return_value = None
        local = "http://127.0.0.1:59649"
        endpoint = "https://replacement.trycloudflare.com"
        pairing_key, nonce = "12" * 32, "34" * 16

        def start(command, folder, log, env):
            log.write_text(endpoint)
            return first_tunnel if "http2" in command else second_tunnel

        def wait(process, delay):
            self.assertIs(process, core)
            if registered.called:
                core.poll.return_value = 0

        with tempfile.TemporaryDirectory() as folder, contextlib.redirect_stdout(io.StringIO()) as output:
            with patch.object(install, "cloudflared_runtime", return_value="cloudflared"), \
                 patch.object(install, "start_process", side_effect=start) as spawned, \
                 patch.object(install, "verify", return_value=endpoint), \
                 patch.object(install, "register_tunnel") as registered, \
                 patch.object(install, "stop") as stopped, \
                 patch.object(install, "wait_with_core", side_effect=wait):
                install.supervise_tunnel(core, Path(folder), local, "probe", None, pairing_key, nonce)
            self.assertEqual(len(spawned.call_args_list), 2)
            self.assertIn("http2", spawned.call_args_list[0].args[0])
            self.assertIn("quic", spawned.call_args_list[1].args[0])
            self.assertEqual([call.args[0] for call in stopped.call_args_list], [first_tunnel, second_tunnel])
            registered.assert_called_once_with(endpoint, pairing_key, nonce)
            self.assertIn("Core local sigue activo", output.getvalue())
            self.assertIn("Vinculado automáticamente con CTGC", output.getvalue())


if __name__ == "__main__":
    unittest.main()
