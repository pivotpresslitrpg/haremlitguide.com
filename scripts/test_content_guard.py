import tempfile
import unittest
from pathlib import Path

from content_guard import validate_generated_content


class ContentGuardTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.content_dir = Path(self.temp_dir.name)
        (self.content_dir / "what-is-litrpg.md").write_text("---\ntitle: Existing\n---\n")

    def tearDown(self):
        self.temp_dir.cleanup()

    def draft(self, body: str, *, date: str = "2026-07-28", post_type: str = "guide", title: str = "A Useful Guide") -> str:
        return f"""---
title: "{title}"
description: "A specific description for readers."
date: "{date}"
type: "{post_type}"
author: "Editorial"
tags: ["guide"]
featured: false
---

{body}
"""

    def validate(self, content: str, *, allow_sourced_claims: bool = False) -> list[str]:
        return validate_generated_content(
            content,
            content_dir=self.content_dir,
            expected_date="2026-07-28",
            expected_type="guide",
            platform_url="https://example.com",
            allowed_internal_links={"/blog/", "/new-releases/"},
            allow_sourced_claims=allow_sourced_claims,
        )

    def test_accepts_supported_well_formed_draft(self):
        body = (
            "[Example](https://example.com) offers a useful catalog. "
            "[Read more](/blog/what-is-litrpg/). "
            + "Readers can compare clear editorial recommendations. " * 70
        )
        self.assertEqual([], self.validate(self.draft(body)))
    def test_rejects_exact_duplicate_title(self):
        body = "[Example](https://example.com). " + "Useful editorial context. " * 180
        issues = self.validate(self.draft(body, title="Existing"))
        self.assertTrue(any("title duplicates existing post" in issue for issue in issues))

    def test_rejects_near_duplicate_evergreen_title(self):
        (self.content_dir / "dungeon-core.md").write_text(
            "---\ntitle: What Is Dungeon Core Fiction? A Complete Guide\ntype: guide\n---\n"
        )
        body = "[Example](https://example.com). " + "Useful editorial context. " * 180
        issues = self.validate(
            self.draft(body, title="Dungeon Core Fiction: The Complete Reader Guide")
        )
        self.assertTrue(any("title is too similar to existing post" in issue for issue in issues))


    def test_rejects_unsupported_metrics(self):
        body = (
            "[Example](https://example.com) is useful. "
            "According to community data, completion rates are 41% higher. "
            + "Readers can compare clear editorial recommendations. " * 70
        )
        issues = self.validate(self.draft(body))
        self.assertTrue(any("percentage claim" in issue for issue in issues))
        self.assertTrue(any("community-data attribution" in issue for issue in issues))
        self.assertTrue(any("audience-performance metric" in issue for issue in issues))

    def test_rejects_claims_credited_to_our_sites_even_when_sourced(self):
        rejected = (
            "According to community data, readers finish these series.",
            "Our database shows this is the pick.",
            "These numbers are data from [Harem-Lit.com](https://harem-lit.com).",
            "Our tracking puts this series first.",
            "The opener holds a perfect 5.0 on the site.",
            "It sits at 4.5 stars among Harem-Lit readers.",
            "The sequel earns 5.0★ this month.",
            "It has a community rating of 4.8 right now.",
        )
        for line in rejected:
            for sourced in (False, True):
                with self.subTest(line=line, sourced=sourced):
                    body = f"[Example](https://example.com). {line} " + "Useful editorial context. " * 180
                    issues = self.validate(self.draft(body), allow_sourced_claims=sourced)
                    self.assertTrue(
                        any("our own sites" in issue or "community star rating" in issue for issue in issues),
                        issues,
                    )

    def test_accepts_plain_links_and_opinions(self):
        accepted = (
            "Browse the catalog at [Harem-Lit.com](https://harem-lit.com).",
            "Readers can leave community ratings on the site.",
            "Our pick for a first series is the one with the warmest cast.",
            "The data model in this story is a tablet that tracks five stars in the sky.",
            "Check the reviews before you buy, then decide for yourself.",
        )
        for line in accepted:
            with self.subTest(line=line):
                body = f"[Example](https://example.com). {line} " + "Useful editorial context. " * 180
                self.assertEqual([], self.validate(self.draft(body)))

    def test_sourced_posts_may_still_quote_percentages(self):
        body = "[Example](https://example.com). The linked study found 11.27%. " + "Useful editorial context. " * 180
        self.assertEqual([], self.validate(self.draft(body), allow_sourced_claims=True))

    def test_rejects_unknown_internal_route(self):
        body = (
            "[Example](https://example.com) is useful. "
            "[Missing](/blog/not-a-real-post/). "
            + "Readers can compare clear editorial recommendations. " * 70
        )
        issues = self.validate(self.draft(body))
        self.assertIn("internal link is not a known route: /blog/not-a-real-post/", issues)

    def test_rejects_wrong_frontmatter_contract(self):
        body = "[Example](https://example.com). " + "Useful editorial context. " * 180
        issues = self.validate(self.draft(body, date="2026-07-27", post_type="news"))
        self.assertTrue(any("frontmatter date" in issue for issue in issues))
        self.assertTrue(any("frontmatter type" in issue for issue in issues))


if __name__ == "__main__":
    unittest.main()
