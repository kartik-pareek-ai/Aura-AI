import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


@pytest.fixture()
def client():
    import telemetry
    telemetry.reset_for_tests()
    from app import app
    with app.test_client() as c:
        yield c
