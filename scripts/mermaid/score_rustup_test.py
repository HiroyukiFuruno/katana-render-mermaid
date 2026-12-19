"""Rustupのハードリンク構成でも両ownerの選択を実行して照合する。"""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from native_cli_shared import rust_tools


class ScoreRustupTest(unittest.TestCase):
    def test_hard_linked_launchers(self) -> None:
        self.verify_launchers(wrapped=False)

    def test_homebrew_launchers(self) -> None:
        self.verify_launchers(wrapped=True)

    def verify_launchers(self, *, wrapped: bool) -> None:
        html = Path(os.environ["HTML_OWNER_ROOT"]).resolve(strict=True)
        rustup = shutil.which("rustup")
        if rustup is None:
            self.fail("Rustup is required")
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary).resolve()
            binary = Path(rustup).resolve(strict=True)
            if binary.read_bytes().startswith(b"#!"):
                binary = binary.parents[1] / "libexec/bin/rustup"
            commands = directory / "bin"
            commands.mkdir()
            dispatcher = directory / "libexec/bin/rustup"
            dispatcher.parent.mkdir(parents=True)
            shutil.copy2(binary, dispatcher)
            names = ("cargo", "rustc")
            for name in ("rustup", *names):
                if wrapped:
                    if name != "rustup":
                        (dispatcher.parent / name).symlink_to(dispatcher)
                    wrapper = commands / name
                    wrapper.write_text(f'#!/bin/sh\nexec "{dispatcher.parent / name}" "$@"\n')
                    wrapper.chmod(0o700)
                else:
                    os.link(dispatcher, commands / name)
            output = directory / "path"
            env = dict(os.environ, RUNNER_TEMP=str(directory), GITHUB_PATH=str(output),
                       PATH=f"{commands}{os.pathsep}{os.environ['PATH']}")
            root = Path.cwd()
            for name in names:
                self.assertEqual(rust_tools.resolve_rust_tool(root, name, env).dispatcher.name, name)
            script = Path(__file__).with_name("score_rustup.py")
            subprocess.run([sys.executable, "-B", script, html], check=True, env=env)
            proxies, = output.read_text().splitlines()
            env["PATH"] = proxies + os.pathsep + env["PATH"]
            for name in names:
                selected = subprocess.check_output(["rustup", "which", name], env=env, text=True)
                tool = rust_tools.resolve_rust_tool(root, name, env)
                self.assertEqual(tool.executable, Path(selected.strip()))
                self.assertEqual(tool.dispatcher.name, "rustup")
                self.assertEqual(subprocess.check_output([name, "--version"], env=env),
                                 subprocess.check_output([tool.executable, "--version"], env=env))
