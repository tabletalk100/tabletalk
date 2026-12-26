"""Set up cafes.

    python3 -m backend.manage add-cafe lorella menu.json     add a cafe, or replace its original menu
    python3 -m backend.manage set-password lorella lorella   login name, cafe; asks for the password
"""
import getpass
import json
import os
import sys

from .menu import check_menu
from .security import hash_password
from .storage import CAFE_ID, FileStorage


def main(args, ask=getpass.getpass):
    store = FileStorage(os.environ.get("TABLETALK_DATA") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "data"))
    if len(args) == 3 and args[0] == "add-cafe":
        _, cafe, path = args
        if not CAFE_ID.fullmatch(cafe):
            return "Use small letters, numbers and dashes for the cafe's id."
        with open(path, encoding="utf-8") as f:
            menu = json.load(f)
        wrong = check_menu(menu) or (menu["restaurant"].get("id") != cafe and "The menu file is for a different cafe id.")
        if wrong:
            return wrong
        store.put_menu(cafe, menu)
        print(f"{menu['restaurant']['name']}: {len(menu['categories'])} categories, {len(menu['items'])} dishes.")
        return None
    if len(args) == 3 and args[0] == "set-password":
        _, username, cafe = args
        if not store.get_menu(cafe):
            return f"There is no cafe called {cafe}. Add it first."
        password = ask("New password (12 characters or more): ")
        if len(password) < 12:
            return "That's too short. Nothing was changed."
        if password != ask("Type it again: "):
            return "The two passwords don't match. Nothing was changed."
        store.put_login(username.lower(), cafe, hash_password(password))
        print(f"{username.lower()} can now log in for {cafe}.")
        return None
    return __doc__


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
