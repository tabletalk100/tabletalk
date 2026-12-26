"""Console passwords and login tokens. Standard library only."""
import base64
import hashlib
import hmac
import json
import secrets
import time

ROUNDS = 600_000
SESSION_SECONDS = 12 * 3600


def hash_password(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ROUNDS)
    return f"pbkdf2${ROUNDS}${salt.hex()}${digest.hex()}"


# Checked when a login name doesn't exist, so a wrong name takes as long as a wrong password.
_NOBODY = f"pbkdf2${ROUNDS}${'00' * 16}${'00' * 32}"


def password_matches(password, stored):
    _, rounds, salt, digest = (stored or _NOBODY).split("$")
    given = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(rounds))
    return hmac.compare_digest(given.hex(), digest) and stored is not None


def _sign(secret, text):
    return hmac.new(secret.encode(), text.encode(), hashlib.sha256).hexdigest()


def _stamp(stored):
    """Ties a token to the current password: changing the password ends every open login."""
    return hashlib.sha256(stored.encode()).hexdigest()[:16]


def make_token(secret, username, stored):
    body = json.dumps({"u": username, "p": _stamp(stored), "exp": int(time.time()) + SESSION_SECONDS})
    text = base64.urlsafe_b64encode(body.encode()).decode()
    return f"{text}.{_sign(secret, text)}"


def read_token(secret, token):
    """Returns (username, password stamp), or None if the token is forged or has run out."""
    text, _, signature = token.partition(".")
    if not hmac.compare_digest(_sign(secret, text).encode(), signature.encode()):
        return None
    try:
        data = json.loads(base64.urlsafe_b64decode(text))
        return (data["u"], data["p"]) if data["exp"] > time.time() else None
    except (ValueError, KeyError, TypeError):
        return None


def token_is_current(stamp, stored):
    return hmac.compare_digest(stamp, _stamp(stored))
