import hashlib
import hmac
import os
import sqlite3
from typing import Optional, Dict, Any

def hash_password(password: str) -> str:
    salt = os.urandom(16).hex()
    derived = hashlib.scrypt(password.encode("utf-8"), salt=bytes.fromhex(salt), n=16384, r=8, p=1, dklen=64)
    return f"{salt}:{derived.hex()}"

def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, key_hex = stored_hash.split(":", 1)
        derived = hashlib.scrypt(password.encode("utf-8"), salt=bytes.fromhex(salt), n=16384, r=8, p=1, dklen=64)
        return hmac.compare_digest(derived.hex(), key_hex)
    except Exception:
        return False

def admin_exists(conn: sqlite3.Connection) -> bool:
    row = conn.execute("SELECT COUNT(*) FROM users WHERE role = 'admin' AND is_active = 1").fetchone()
    return bool(row and row[0] > 0)

def authenticate_user(conn: sqlite3.Connection, email: str, password: str) -> Optional[Dict[str, Any]]:
    row = conn.execute(
        """SELECT u.id, u.name, u.email, u.password_hash, u.role, u.branch_id, u.is_active, b.name
           FROM users u
           LEFT JOIN branches b ON b.id = u.branch_id
           WHERE LOWER(u.email) = LOWER(?)""",
        (email.strip(),),
    ).fetchone()
    if not row or not row[6]:
        return None
    if not verify_password(password, row[3]):
        return None
    return {
        "id": row[0],
        "name": row[1],
        "email": row[2],
        "role": row[4],
        "branch_id": row[5],
        "branch_name": row[7],
    }
