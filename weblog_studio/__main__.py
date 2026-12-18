import os
import sys
from pathlib import Path

from .desktop import launch

if __name__ == "__main__":
    python = Path(__file__).resolve().parents[1] / ".venv" / "Scripts" / "python.exe"
    if sys.prefix == sys.base_prefix and python.is_file():
        os.execv(str(python), [str(python), "-m", "weblog_studio", *sys.argv[1:]])
    launch()
