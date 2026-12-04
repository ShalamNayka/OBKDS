"""Unit tests for the rule-based NLP functions."""
from datetime import date

from app.services import nlp


def test_split_sentences_keeps_heading_context():
    text = "Refund Policy\nCustomers can request a refund within 30 days. Refunds take 5 business days."
    sentences = nlp.split_sentences(text)
    assert [s.text for s in sentences] == [
        "Customers can request a refund within 30 days.",
        "Refunds take 5 business days.",
    ]
    assert sentences[0].heading == "Refund Policy"
    assert sentences[0].embedding_text.startswith("Refund Policy: ")


def test_extract_monetary_and_percentage():
    facts = nlp.extract_facts("Meal allowance is $75 per day and a 15% fee applies above Rs. 2,000.")
    money = {(f.unit, f.value_numeric) for f in facts if f.fact_type == "monetary"}
    assert money == {("USD", 75), ("INR", 2000)}
    assert [f.value_numeric for f in facts if f.fact_type == "percentage"] == [15]


def test_extract_duration_normalised_to_days():
    facts = nlp.extract_facts("Claims must be submitted within 2 weeks or thirty (30) days for travel.")
    durations = sorted(f.value_numeric for f in facts if f.fact_type == "duration")
    assert durations == [14, 30]


def test_extract_dates_and_counts():
    facts = nlp.extract_facts("Two manager approvals are required from March 1, 2025.")
    types = {f.fact_type for f in facts}
    assert {"date", "count"} <= types
    date_fact = next(f for f in facts if f.fact_type == "date")
    assert date.fromordinal(int(date_fact.value_numeric)) == date(2025, 3, 1)


def test_business_days_not_compared_with_calendar_days():
    a = nlp.extract_facts("Refunds are processed within 10 business days.")
    b = nlp.extract_facts("Refunds are processed within 10 days.")
    assert set(nlp.comparable_values(a, "duration")) == {"business"}
    assert set(nlp.comparable_values(b, "duration")) == {"calendar"}


def test_polarity():
    assert nlp.polarity("Cash refunds are allowed for small purchases.") == 1
    assert nlp.polarity("Cash refunds are not allowed for any purchase.") == -1
    assert nlp.polarity("Multi-factor authentication is optional.") == -1


def test_explicit_marker_and_expired_date():
    assert nlp.find_explicit_markers("This procedure is deprecated.") == "deprecated"
    assert nlp.find_explicit_markers("This procedure is current.") is None
    expired = nlp.find_expired_dates("The allowance is valid until December 31, 2022.", date(2025, 1, 1))
    assert expired == date(2022, 12, 31)
    assert nlp.find_expired_dates("The allowance is valid until December 31, 2030.", date(2025, 1, 1)) is None


def test_keywords_and_jaccard():
    a = nlp.keywords("Refunds are processed within 10 business days")
    b = nlp.keywords("Refund processing takes 5 business days")
    assert "refund" in a and "refund" in b
    assert nlp.jaccard(a, b) > 0.2
