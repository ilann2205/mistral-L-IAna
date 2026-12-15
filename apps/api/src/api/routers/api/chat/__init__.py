"""Chat with the app's agent, on behalf of the signed-in user the gateway serves."""

from fastapi import params

# The access rule, cascading to every module here. The apps gateway signs users in and scopes
# their token to the request; this group declares no extra dependency of its own.
dependencies: tuple[params.Depends, ...] = ()
