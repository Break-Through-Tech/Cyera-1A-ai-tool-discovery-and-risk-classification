"""Persist and read the exact Dataset B input of a published Analysis Run."""

from sqlalchemy import Connection, insert, select

from app.db.tables import run_metadata_snapshots
from app.pipeline.identity import ToolMetadataSnapshot


def save_run_metadata(connection: Connection, run_id: str, snapshot: ToolMetadataSnapshot) -> None:
    connection.execute(insert(run_metadata_snapshots).values(
        run_id=run_id, source_version=snapshot.version, sha256=snapshot.sha256,
        content=snapshot.content,
    ))


def load_run_metadata(connection: Connection, run_id: str) -> ToolMetadataSnapshot | None:
    row = connection.execute(
        select(run_metadata_snapshots).where(run_metadata_snapshots.c.run_id == run_id)
    ).one_or_none()
    if row is None:
        return None
    if row.content is None:
        return ToolMetadataSnapshot((), row.source_version)
    snapshot = ToolMetadataSnapshot.from_content(row.content, row.source_version)
    if snapshot.sha256 != row.sha256:
        raise ValueError("Stored Run metadata fingerprint is invalid.")
    return snapshot
