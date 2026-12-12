"""ticket type and attachment

Revision ID: 0002
Revises: 0001
Create Date: 2026-11-11
"""

from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tickets",
        sa.Column("type", sa.String(length=32), nullable=False, server_default="bug"),
    )
    op.add_column("tickets", sa.Column("attachment", sa.String(length=80), nullable=True))


def downgrade() -> None:
    op.drop_column("tickets", "attachment")
    op.drop_column("tickets", "type")
