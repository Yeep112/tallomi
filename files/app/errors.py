"""The error the screens show verbatim (kept here so every module can raise it without importing the whole book)."""


class BookError(ValueError):
    """User-facing error (shown verbatim in the UI)."""

    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status
