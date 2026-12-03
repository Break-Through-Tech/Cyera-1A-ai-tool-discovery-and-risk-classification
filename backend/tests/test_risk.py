import unittest

from app.pipeline.risk import (
    RISK_RULE_VERSION,
    RiskFacts,
    assess,
    not_assessed,
)


class RiskRubricV2Test(unittest.TestCase):
    def check(self, facts: RiskFacts, tier: str, flagged: bool, flag_reasons=None):
        assessment = assess(facts, event_ids=("evt_1",))
        self.assertEqual(assessment.tier, tier)
        self.assertEqual(assessment.investigation_flag, flagged)
        if flag_reasons is not None:
            self.assertEqual(assessment.flag_reasons, flag_reasons)
        return assessment

    def test_rule_version_is_v2_1(self):
        self.assertEqual(RISK_RULE_VERSION, "owasp-usage-risk-v2.1")

    def test_governed_tool_matrix(self):
        # governed x public/internal/confidential -> Low; restricted -> Medium
        self.check(
            RiskFacts("approved", "no", "yes", "public", "presence"),
            "Low",
            False,
            [],
        )
        self.check(
            RiskFacts("approved", "no", "yes", "internal", "presence"),
            "Low",
            False,
            [],
        )
        self.check(
            RiskFacts("approved", "no", "yes", "confidential", "content_submission"),
            "Low",
            False,
            [],
        )
        self.check(
            RiskFacts("approved", "no", "yes", "restricted", "presence"),
            "Medium",
            False,
        )

    def test_ungoverned_tool_is_high_for_internal_and_above(self):
        assessment = self.check(
            RiskFacts("unapproved", "yes", "no", "internal", "presence"),
            "High",
            True,
        )
        self.assertEqual(assessment.governance_level, "ungoverned")
        self.assertIn("high_tier", assessment.flag_reasons)
        self.assertIn("unapproved_tool", assessment.flag_reasons)

    def test_x1_content_submission_escalates_partial_confidential_to_high(self):
        presence = self.check(
            RiskFacts("approved", "unknown", "yes", "confidential", "presence"),
            "Medium",
            False,
        )
        self.assertIsNone(presence.escalation)

        submission = self.check(
            RiskFacts("approved", "unknown", "yes", "confidential", "content_submission"),
            "High",
            True,
        )
        self.assertEqual(submission.base_tier, "Medium")
        self.assertEqual(submission.escalation, "X1")
        self.assertTrue(submission.tier_raised)

    def test_x2_access_grant_escalates_non_governed_tool(self):
        grant = self.check(
            RiskFacts("unapproved", "unknown", "unknown", "public", "access_grant"),
            "High",
            True,
        )
        self.assertEqual(grant.base_tier, "Medium")
        self.assertEqual(grant.escalation, "X2")
        self.assertTrue(grant.tier_raised)

    def test_all_unknown_is_unresolved_not_medium(self):
        assessment = self.check(
            RiskFacts("unknown", "unknown", "unknown", "internal", "presence"),
            "unresolved",
            True,
        )
        self.assertIn("all_tool_facts_unknown", assessment.reason_codes)
        self.assertIn("insufficient_evidence_for_tier", assessment.flag_reasons)

    def test_conditional_training_counts_as_unknown(self):
        assessment = self.check(
            RiskFacts("approved", "conditional", "yes", "internal", "presence"),
            "Medium",
            False,
        )
        self.assertIn("training_on_customer_data", assessment.unknown_facts)
        self.check(
            RiskFacts("unknown", "conditional", "unknown", "internal", "presence"),
            "unresolved",
            True,
        )

    def test_not_assessed_for_unresolved_identity_or_ai(self):
        facts = RiskFacts("unknown", "unknown", "unknown", "internal", "presence")
        res = not_assessed(facts, False, "unresolved")
        self.assertEqual(res.tier, "not_assessed")
        self.assertTrue(res.investigation_flag)
        self.assertIn("tool_not_assessed", res.flag_reasons)

    def test_invalid_fact_values_are_rejected(self):
        with self.assertRaises(ValueError):
            assess(RiskFacts("maybe", "no", "yes"))


if __name__ == "__main__":
    unittest.main()
