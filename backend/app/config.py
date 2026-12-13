"""Runtime settings, read from environment variables.

The defaults suit a local checkout; the Docker image sets both.
"""

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]

# Local runs read OPENROUTER_API_KEY from the repo's .env. Variables that are
# already set (Docker's --env-file) win.
load_dotenv(REPO_ROOT / ".env")


@dataclass(frozen=True)
class Settings:
    db_path: Path
    static_dir: Path

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            db_path=Path(
                os.environ.get("PRELEGAL_DB_PATH", REPO_ROOT / "backend" / "data" / "prelegal.db")
            ),
            static_dir=Path(
                os.environ.get("PRELEGAL_STATIC_DIR", REPO_ROOT / "frontend" / "out")
            ),
        )
