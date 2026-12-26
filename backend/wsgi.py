"""Entry point for a production server, for example:  gunicorn backend.wsgi:application

Settings come from the environment, never from the code:
    TABLETALK_SECRET           required, at least 32 random characters
    TABLETALK_DATA             folder for FileStorage (default backend/data)
    TABLETALK_PHOTO_BASE       where browsers load uploaded photos from (default api/photos)
    TABLETALK_TRUSTED_PROXIES  how many proxies or load balancers sit in front (default 0)
"""
import os

from .app import create_app
from .storage import FileStorage

application = create_app(
    FileStorage(os.environ.get("TABLETALK_DATA") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")),
    secret=os.environ.get("TABLETALK_SECRET", ""),
    photo_base=os.environ.get("TABLETALK_PHOTO_BASE", "api/photos"),
    trusted_proxies=int(os.environ.get("TABLETALK_TRUSTED_PROXIES", "0")),
)
