"""Reject text PostgreSQL cannot store before executing any database writes."""

from pydantic import BaseModel, field_validator


class InputModel(BaseModel):
    @field_validator("*", mode="before")
    @classmethod
    def validate_text(cls, value):
        pending = [value]
        while pending:
            part = pending.pop()
            if isinstance(part, str):
                if "\x00" in part:
                    raise ValueError("Remove the null character from this field.")
            elif isinstance(part, dict):
                pending.extend(part.keys())
                pending.extend(part.values())
            elif isinstance(part, (list, tuple)):
                pending.extend(part)
        return value
