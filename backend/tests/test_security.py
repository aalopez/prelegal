from app.security import hash_password, hash_token, new_token, verify_password


def test_password_hash_round_trip():
    stored = hash_password("s3cret-pass")
    assert stored.startswith("scrypt$")
    assert "s3cret-pass" not in stored
    assert verify_password("s3cret-pass", stored)
    assert not verify_password("wrong-pass", stored)


def test_same_password_gets_a_different_salt():
    assert hash_password("same-password") != hash_password("same-password")


def test_malformed_hashes_never_verify():
    for stored in ["", "x", "bcrypt$1$2$3$aa$bb", "scrypt$n$r$p$zz$zz", "scrypt$16384$8$1$00$", "scrypt$16384$8$1$00$zz"]:
        assert not verify_password("anything", stored)


def test_tokens_are_random_and_stored_hashed():
    a, b = new_token(), new_token()
    assert a != b and len(a) >= 40
    assert hash_token(a) == hash_token(a) != a
