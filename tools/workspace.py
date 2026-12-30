"""Binary-safe PostgreSQL backups for Compose or a local PostgreSQL installation."""

import argparse
import os
import re
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("action", choices=["backup", "restore"])
parser.add_argument("file", type=Path)
parser.add_argument("--database", default="pilot")
parser.add_argument(
    "--native",
    action="store_true",
    help="Use PGHOST, PGPORT and PGUSER instead of Docker",
)
args = parser.parse_args()
if not re.fullmatch("[a-z][a-z0-9_]{0,55}", args.database):
    parser.error("Use lowercase letters, digits and underscores for the database.")
prefix = [] if args.native else ["docker", "compose", "exec", "-T", "db"]
user = ["-U", os.getenv("PGUSER", "pilot") if args.native else "pilot"]


def run(command, *options, **kwargs):
    subprocess.run([*prefix, command, *user, *options], check=True, **kwargs)


if args.action == "backup":
    with args.file.open("xb") as output:
        try:
            run(
                "pg_dump",
                "--format=custom",
                "--no-owner",
                "--no-acl",
                args.database,
                stdout=output,
            )
        except BaseException:
            output.close()
            args.file.unlink(missing_ok=True)
            raise
    print("Backup written to", args.file)
else:
    if not args.database.startswith("recovery_"):
        parser.error("Restore requires a fresh database name beginning with recovery_")
    with args.file.open("rb", buffering=0) as archive:
        if archive.read(5) != b"PGDMP":
            parser.error("Expected a PostgreSQL custom-format archive")
        archive.seek(0)
        run("createdb", args.database)
        run(
            "pg_restore",
            "--single-transaction",
            "--exit-on-error",
            "--no-owner",
            "--no-acl",
            "-d",
            args.database,
            stdin=archive,
        )
    run(
        "psql",
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        "-d",
        args.database,
        "-c",
        "SELECT version_num, (SELECT count(*) FROM applications) AS applications FROM alembic_version",
    )
    print("Restored to", args.database, ". Active database unchanged.")
