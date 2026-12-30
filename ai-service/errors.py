class UserError(Exception):
    """A problem the user can fix. The message is shown as it is."""

    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.status = status
