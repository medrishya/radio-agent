
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock
from app.workers import email_tasks

import pytest

from app.workers.email_tasks import (
    build_unsubscribe_url,
    finalize_campaign_if_finished,
    validate_campaign_recipient_scope,
    render_campaign_email,
)

def make_campaign(
    approval_mode="test_only",
    approved_count=2,
):
    return SimpleNamespace(
        id=uuid.uuid4(),
        name="Test Campaign",
        subject="Test Subject",
        message="Test message",
        template_variables={},
        status="sending",
        approved_at=datetime.now(timezone.utc),
        approval_mode=approval_mode,
        approved_recipient_count=approved_count,
        completed_at=None,
    )


def test_test_only_scope_accepts_only_test_recipients():
    db = MagicMock()
    campaign = make_campaign("test_only", 2)

    db.scalar.side_effect = [2, 0]

    result = validate_campaign_recipient_scope(
        db,
        campaign,
        campaign.id,
    )

    assert result is True
    assert db.scalar.call_count == 2


def test_test_only_scope_rejects_station_recipients():
    db = MagicMock()
    campaign = make_campaign("test_only", 2)

    db.scalar.side_effect = [2, 1]

    result = validate_campaign_recipient_scope(
        db,
        campaign,
        campaign.id,
    )

    assert result is False


def test_live_scope_accepts_only_station_recipients():
    db = MagicMock()
    campaign = make_campaign("live", 2)

    db.scalar.side_effect = [2, 2]

    result = validate_campaign_recipient_scope(
        db,
        campaign,
        campaign.id,
    )

    assert result is True


def test_live_scope_rejects_test_recipients():
    db = MagicMock()
    campaign = make_campaign("live", 2)

    db.scalar.side_effect = [2, 1]

    result = validate_campaign_recipient_scope(
        db,
        campaign,
        campaign.id,
    )

    assert result is False


def test_scope_rejects_recipient_count_mismatch():
    db = MagicMock()
    campaign = make_campaign("live", 3)

    db.scalar.return_value = 2

    result = validate_campaign_recipient_scope(
        db,
        campaign,
        campaign.id,
    )

    assert result is False


def test_scope_rejects_missing_approval():
    db = MagicMock()
    campaign = make_campaign()
    campaign.approved_at = None

    result = validate_campaign_recipient_scope(
        db,
        campaign,
        campaign.id,
    )

    assert result is False
    db.scalar.assert_not_called()


def test_scope_rejects_invalid_approval_mode():
    db = MagicMock()
    campaign = make_campaign("invalid", 2)

    result = validate_campaign_recipient_scope(
        db,
        campaign,
        campaign.id,
    )

    assert result is False
    db.scalar.assert_not_called()


def test_finalize_campaign_marks_successful_completion():
    db = MagicMock()
    campaign = make_campaign()

    db.scalar.side_effect = [
        campaign,  # Campaign lookup
        None,      # No unfinished recipients
        0,         # No failed recipients
    ]

    result = finalize_campaign_if_finished(
        db,
        campaign.id,
    )

    assert result is True
    assert campaign.status == "completed"
    assert campaign.completed_at is not None
    db.commit.assert_called_once()


def test_finalize_campaign_marks_completion_with_errors():
    db = MagicMock()
    campaign = make_campaign()

    db.scalar.side_effect = [
        campaign,
        None,
        2,
    ]

    result = finalize_campaign_if_finished(
        db,
        campaign.id,
    )

    assert result is True
    assert campaign.status == "completed_with_errors"
    assert campaign.completed_at is not None
    db.commit.assert_called_once()


def test_finalize_campaign_does_not_finish_with_remaining_recipients():
    db = MagicMock()
    campaign = make_campaign()

    remaining_recipient_id = uuid.uuid4()

    db.scalar.side_effect = [
        campaign,
        remaining_recipient_id,
    ]

    result = finalize_campaign_if_finished(
        db,
        campaign.id,
    )

    assert result is False
    assert campaign.status == "sending"
    db.commit.assert_not_called()


def test_finalize_campaign_ignores_missing_campaign():
    db = MagicMock()
    db.scalar.return_value = None

    result = finalize_campaign_if_finished(
        db,
        uuid.uuid4(),
    )

    assert result is False
    db.commit.assert_not_called()


def test_build_unsubscribe_url(monkeypatch):
    from app.workers import email_tasks

    monkeypatch.setattr(
        email_tasks.settings,
        "PUBLIC_API_URL",
        "https://example.com/",
    )

    monkeypatch.setattr(
        email_tasks.UnsubscribeService,
        "generate_token",
        lambda email: "mocked-token",
    )

    result = build_unsubscribe_url("test@example.com")

    assert result == (
        "https://example.com/unsubscribe/mocked-token"
    )


def test_build_unsubscribe_url_requires_public_api_url(monkeypatch):
    from app.workers import email_tasks

    monkeypatch.setattr(
        email_tasks.settings,
        "PUBLIC_API_URL",
        "",
    )

    with pytest.raises(
        RuntimeError,
        match="PUBLIC_API_URL is not configured",
    ):
        build_unsubscribe_url("test@example.com")

def test_send_campaign_successfully_sends_recipient(monkeypatch):
    campaign_id = uuid.uuid4()
    recipient_id = uuid.uuid4()

    campaign = make_campaign("test_only", 1)
    campaign.id = campaign_id
    campaign.subject = "Test subject"
    campaign.message = "Test message"

    recipient = SimpleNamespace(
        id=recipient_id,
        campaign_id=campaign_id,
        recipient_email="test@example.com",
        status="pending",
        retry_count=0,
        provider_message_id=None,
        sent_at=None,
        error_message=None,
    )

    db = MagicMock()

    db.scalar.return_value = campaign
    db.scalars.return_value.all.return_value = [recipient]
    db.get.return_value = recipient

    monkeypatch.setattr(
        email_tasks,
        "SessionLocal",
        lambda: db,
    )

    monkeypatch.setattr(
        email_tasks,
        "validate_campaign_recipient_scope",
        lambda **kwargs: True,
    )

    monkeypatch.setattr(
        email_tasks,
        "finalize_campaign_if_finished",
        lambda **kwargs: True,
    )

    monkeypatch.setattr(
        email_tasks.EmailSuppressionService,
        "is_suppressed",
        lambda db, email: False,
    )

    monkeypatch.setattr(
        email_tasks,
        "append_unsubscribe_link",
        lambda message, email: (
            message + "\nUnsubscribe: https://example.com/unsubscribe"
        ),
    )

    provider_mock = MagicMock(
        return_value={"id": "resend-message-123"}
    )

    monkeypatch.setattr(
        email_tasks.EmailProviderService,
        "send_email",
        provider_mock,
    )

    result = email_tasks.send_campaign.run(str(campaign_id))

    assert result["status"] == "processed"
    assert result["sent"] == 1
    assert result["failed"] == 0
    assert result["suppressed"] == 0

    assert recipient.status == "sent"
    assert recipient.retry_count == 1
    assert recipient.provider_message_id == "resend-message-123"
    assert recipient.sent_at is not None
    assert recipient.error_message is None

    provider_mock.assert_called_once()

    provider_args = provider_mock.call_args.kwargs

    assert provider_args["recipient"] == "test@example.com"
    assert provider_args["subject"] == "Test subject"
    assert "Unsubscribe:" in provider_args["message"]
    assert provider_args["idempotency_key"] == (
        f"campaign-{campaign_id}-recipient-{recipient_id}"
    )

    db.close.assert_called_once()

def test_send_campaign_skips_suppressed_recipient(monkeypatch):
    campaign_id = uuid.uuid4()
    recipient_id = uuid.uuid4()

    campaign = make_campaign("test_only", 1)
    campaign.id = campaign_id
    campaign.subject = "Test subject"
    campaign.message = "Test message"

    recipient = SimpleNamespace(
        id=recipient_id,
        campaign_id=campaign_id,
        recipient_email="blocked@example.com",
        status="pending",
        retry_count=0,
        provider_message_id=None,
        sent_at=None,
        error_message=None,
    )

    db = MagicMock()
    db.scalar.return_value = campaign
    db.scalars.return_value.all.return_value = [recipient]
    db.get.return_value = recipient

    monkeypatch.setattr(email_tasks, "SessionLocal", lambda: db)

    monkeypatch.setattr(
        email_tasks,
        "validate_campaign_recipient_scope",
        lambda **kwargs: True,
    )

    monkeypatch.setattr(
        email_tasks,
        "finalize_campaign_if_finished",
        lambda **kwargs: True,
    )

    monkeypatch.setattr(
        email_tasks.EmailSuppressionService,
        "is_suppressed",
        lambda db, email: True,
    )

    provider_mock = MagicMock()

    monkeypatch.setattr(
        email_tasks.EmailProviderService,
        "send_email",
        provider_mock,
    )

    result = email_tasks.send_campaign.run(str(campaign_id))

    assert result["status"] == "processed"
    assert result["sent"] == 0
    assert result["failed"] == 0
    assert result["suppressed"] == 1

    assert recipient.status == "suppressed"
    assert recipient.error_message == (
        "Recipient is globally suppressed."
    )

    provider_mock.assert_not_called()
    db.close.assert_called_once()

def test_send_campaign_failure_marks_recipient_retrying(monkeypatch):
    campaign_id = uuid.uuid4()
    recipient_id = uuid.uuid4()

    campaign = make_campaign("test_only", 1)
    campaign.id = campaign_id
    campaign.subject = "Test subject"
    campaign.message = "Test message"

    recipient = SimpleNamespace(
        id=recipient_id,
        campaign_id=campaign_id,
        recipient_email="test@example.com",
        status="pending",
        retry_count=0,
        provider_message_id=None,
        sent_at=None,
        error_message=None,
    )

    db = MagicMock()
    db.scalar.return_value = campaign
    db.scalars.return_value.all.return_value = [recipient]
    db.get.return_value = recipient

    monkeypatch.setattr(email_tasks, "SessionLocal", lambda: db)

    monkeypatch.setattr(
        email_tasks,
        "validate_campaign_recipient_scope",
        lambda **kwargs: True,
    )

    monkeypatch.setattr(
        email_tasks,
        "finalize_campaign_if_finished",
        lambda **kwargs: False,
    )

    monkeypatch.setattr(
        email_tasks.EmailSuppressionService,
        "is_suppressed",
        lambda db, email: False,
    )

    monkeypatch.setattr(
        email_tasks,
        "append_unsubscribe_link",
        lambda message, email: message,
    )

    provider_mock = MagicMock(
        side_effect=RuntimeError("Resend temporarily unavailable")
    )

    monkeypatch.setattr(
        email_tasks.EmailProviderService,
        "send_email",
        provider_mock,
    )

    result = email_tasks.send_campaign.run(str(campaign_id))

    assert result["status"] == "processed"
    assert result["sent"] == 0
    assert result["failed"] == 0
    assert result["suppressed"] == 0

    assert recipient.status == "retrying"
    assert recipient.retry_count == 1
    assert recipient.error_message == (
        "Resend temporarily unavailable"
    )

    provider_mock.assert_called_once()
    db.close.assert_called_once()

def test_send_campaign_failure_exhausts_retries(monkeypatch):
    campaign_id = uuid.uuid4()
    recipient_id = uuid.uuid4()

    campaign = make_campaign("test_only", 1)
    campaign.id = campaign_id
    campaign.subject = "Test subject"
    campaign.message = "Test message"

    recipient = SimpleNamespace(
        id=recipient_id,
        campaign_id=campaign_id,
        recipient_email="test@example.com",
        status="pending",
        retry_count=2,
        provider_message_id=None,
        sent_at=None,
        error_message=None,
    )

    db = MagicMock()
    db.scalar.return_value = campaign
    db.scalars.return_value.all.return_value = [recipient]
    db.get.return_value = recipient

    monkeypatch.setattr(email_tasks, "SessionLocal", lambda: db)

    monkeypatch.setattr(
        email_tasks,
        "validate_campaign_recipient_scope",
        lambda **kwargs: True,
    )

    monkeypatch.setattr(
        email_tasks,
        "finalize_campaign_if_finished",
        lambda **kwargs: False,
    )

    monkeypatch.setattr(
        email_tasks.EmailSuppressionService,
        "is_suppressed",
        lambda db, email: False,
    )

    monkeypatch.setattr(
        email_tasks,
        "append_unsubscribe_link",
        lambda message, email: message,
    )

    provider_mock = MagicMock(
        side_effect=RuntimeError("Permanent delivery failure")
    )

    monkeypatch.setattr(
        email_tasks.EmailProviderService,
        "send_email",
        provider_mock,
    )

    result = email_tasks.send_campaign.run(str(campaign_id))

    assert result["status"] == "processed"
    assert result["sent"] == 0
    assert result["failed"] == 1
    assert result["suppressed"] == 0

    assert recipient.status == "failed"
    assert recipient.retry_count == 3
    assert recipient.error_message == "Permanent delivery failure"

    provider_mock.assert_called_once()
    db.close.assert_called_once()

def test_send_campaign_invalid_live_scope_blocks_all_sending(monkeypatch):
    campaign_id = uuid.uuid4()

    campaign = make_campaign("live", 2)
    campaign.id = campaign_id

    db = MagicMock()
    db.scalar.return_value = campaign

    monkeypatch.setattr(email_tasks, "SessionLocal", lambda: db)

    monkeypatch.setattr(
        email_tasks,
        "validate_campaign_recipient_scope",
        lambda **kwargs: False,
    )

    provider_mock = MagicMock()

    monkeypatch.setattr(
        email_tasks.EmailProviderService,
        "send_email",
        provider_mock,
    )

    result = email_tasks.send_campaign.run(str(campaign_id))

    assert result["status"] == "approval_invalidated"
    assert campaign.status == "approval_invalidated"
    assert campaign.completed_at is not None

    provider_mock.assert_not_called()
    db.commit.assert_called_once()
    db.close.assert_called_once()

def test_individual_retry_blocks_station_recipient(monkeypatch):
    campaign_id = uuid.uuid4()
    recipient_id = uuid.uuid4()

    campaign = make_campaign("test_only", 1)
    campaign.id = campaign_id

    recipient = SimpleNamespace(
        id=recipient_id,
        campaign_id=campaign_id,
        station_id=uuid.uuid4(),
        recipient_email="station@example.com",
        status="retrying",
        retry_count=1,
        error_message=None,
    )

    db = MagicMock()
    db.scalar.side_effect = [campaign, recipient]

    monkeypatch.setattr(email_tasks, "SessionLocal", lambda: db)

    provider_mock = MagicMock()

    monkeypatch.setattr(
        email_tasks.EmailProviderService,
        "send_email",
        provider_mock,
    )

    result = email_tasks.send_campaign_recipient.run(
        str(campaign_id),
        str(recipient_id),
    )

    assert result["status"] == "station_recipient_blocked"
    assert recipient.status == "failed"
    assert "Individual retry is restricted" in recipient.error_message

    provider_mock.assert_not_called()
    db.commit.assert_called_once()
    db.close.assert_called_once()

def test_individual_retry_successfully_sends_test_recipient(monkeypatch):
    campaign_id = uuid.uuid4()
    recipient_id = uuid.uuid4()

    campaign = make_campaign("test_only", 1)
    campaign.id = campaign_id
    campaign.subject = "Test subject"
    campaign.message = "Test message"

    recipient = SimpleNamespace(
        id=recipient_id,
        campaign_id=campaign_id,
        station_id=None,
        recipient_email="test@example.com",
        status="retrying",
        retry_count=1,
        provider_message_id=None,
        sent_at=None,
        error_message=None,
    )

    db = MagicMock()
    db.scalar.side_effect = [campaign, recipient]
    db.get.return_value = recipient

    monkeypatch.setattr(email_tasks, "SessionLocal", lambda: db)

    monkeypatch.setattr(
        email_tasks.EmailSuppressionService,
        "is_suppressed",
        lambda db, email: False,
    )

    monkeypatch.setattr(
        email_tasks,
        "append_unsubscribe_link",
        lambda message, email: message + "\nUnsubscribe",
    )

    monkeypatch.setattr(
        email_tasks,
        "finalize_campaign_if_finished",
        lambda **kwargs: False,
    )

    provider_mock = MagicMock(
        return_value={"id": "resend-retry-123"}
    )

    monkeypatch.setattr(
        email_tasks.EmailProviderService,
        "send_email",
        provider_mock,
    )

    result = email_tasks.send_campaign_recipient.run(
        str(campaign_id),
        str(recipient_id),
    )

    assert result["status"] == "processed"
    assert recipient.status == "sent"
    assert recipient.retry_count == 2
    assert recipient.provider_message_id == "resend-retry-123"
    assert recipient.sent_at is not None
    assert recipient.error_message is None

    provider_mock.assert_called_once()

    provider_args = provider_mock.call_args.kwargs

    assert provider_args["recipient"] == "test@example.com"
    assert "Unsubscribe" in provider_args["message"]
    assert provider_args["idempotency_key"] == (
        f"campaign-{campaign_id}"
        f"-recipient-{recipient_id}"
        "-attempt-2"
    )

    db.close.assert_called_once()

def test_individual_retry_skips_suppressed_recipient(monkeypatch):
    campaign_id = uuid.uuid4()
    recipient_id = uuid.uuid4()

    campaign = make_campaign("test_only", 1)
    campaign.id = campaign_id

    recipient = SimpleNamespace(
        id=recipient_id,
        campaign_id=campaign_id,
        station_id=None,
        recipient_email="blocked@example.com",
        status="retrying",
        retry_count=1,
        error_message=None,
    )

    db = MagicMock()
    db.scalar.side_effect = [campaign, recipient]

    monkeypatch.setattr(email_tasks, "SessionLocal", lambda: db)

    monkeypatch.setattr(
        email_tasks.EmailSuppressionService,
        "is_suppressed",
        lambda db, email: True,
    )

    provider_mock = MagicMock()

    monkeypatch.setattr(
        email_tasks.EmailProviderService,
        "send_email",
        provider_mock,
    )

    result = email_tasks.send_campaign_recipient.run(
        str(campaign_id),
        str(recipient_id),
    )

    assert result["status"] == "suppressed"
    assert recipient.status == "suppressed"
    assert recipient.error_message == (
        "Recipient is globally suppressed."
    )

    provider_mock.assert_not_called()
    db.commit.assert_called_once()
    db.close.assert_called_once()

def test_celery_beat_schedules_email_retry_every_minute():
    schedule = email_tasks.celery_app.conf.beat_schedule

    assert "retry-email-campaigns-every-minute" in schedule

    task_config = schedule[
        "retry-email-campaigns-every-minute"
    ]

    assert task_config["task"] == "email.retry_campaigns"
    assert task_config["schedule"] == 60.0

def test_render_campaign_email_populates_artist_and_station_variables():
    campaign = SimpleNamespace(
        id=uuid.uuid4(),
        subject="Music submission from {{artist_name}} to {{station_name}}",
        message=(
            "Hello {{station_name}},\n"
            "I am {{artist_name}}.\n"
            "Listen here: {{music_link}}\n"
            "Genres: {{station_genres}}"
        ),
        template_variables={
            "artist_name": "Awdrisyaw",
            "music_link": "https://example.com/music",
        },
    )

    station = SimpleNamespace(
        name="Example Radio",
        website="https://radio.example.com",
        email="contact@radio.example.com",
        phone="+123456789",
        country="United Kingdom",
        city="London",
        genres=["Pop", "Hip-Hop"],
        language="English",
        description="Independent radio station",
        contact_page_url="https://radio.example.com/contact",
    )

    recipient = SimpleNamespace(
        id=uuid.uuid4(),
        station=station,
    )

    subject, message = render_campaign_email(
        campaign,
        recipient,
    )

    assert subject == "Music submission from Awdrisyaw to Example Radio"
    assert "Hello Example Radio" in message
    assert "I am Awdrisyaw" in message
    assert "https://example.com/music" in message
    assert "Genres: Pop, Hip-Hop" in message
    assert "{{station_name}}" not in message
    assert "{{artist_name}}" not in message


def test_render_campaign_email_detects_missing_variables(caplog):
    campaign = SimpleNamespace(
        id=uuid.uuid4(),
        subject="Submission from {{artist_name}}",
        message="Hello {{station_name}}, listen to {{release_title}}",
        template_variables={
            "artist_name": "Awdrisyaw",
        },
    )

    recipient = SimpleNamespace(
        id=uuid.uuid4(),
        station=None,
    )

    with caplog.at_level("WARNING"):
        subject, message = render_campaign_email(
            campaign,
            recipient,
        )

    assert subject == "Submission from Awdrisyaw"
    assert "Hello , listen to " == message

    assert "station_name" in caplog.text
    assert "release_title" in caplog.text


def test_render_campaign_email_station_values_override_campaign_values():
    campaign = SimpleNamespace(
        id=uuid.uuid4(),
        subject="Hello {{station_name}}",
        message="Contact {{station_email}}",
        template_variables={
            "station_name": "Incorrect Station",
            "station_email": "incorrect@example.com",
        },
    )

    station = SimpleNamespace(
        name="Correct Radio",
        website=None,
        email="contact@correctradio.com",
        phone=None,
        country="Nepal",
        city="Kathmandu",
        genres=["Rock"],
        language="English",
        description=None,
        contact_page_url=None,
    )

    recipient = SimpleNamespace(
        id=uuid.uuid4(),
        station=station,
    )

    subject, message = render_campaign_email(
        campaign,
        recipient,
    )

    assert subject == "Hello Correct Radio"
    assert message == "Contact contact@correctradio.com"