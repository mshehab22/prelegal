# Legal document templates

The dataset of standard agreements Prelegal drafts from. Each template is Markdown that the system will later fill in and modify for the user.

## Contents

- `*.md`: the standard terms of each agreement (the Mutual NDA also has a cover page, `mutual-nda-cover-page.md`).
- `LICENSE.txt`: the CC BY 4.0 license notice for everything in this folder.

The catalog of these templates is `catalog.json` in the project root: one entry per template with its id, name, description, `filename` (relative to this folder), version, files, source, license, and `fields`.

`fields` lists the defined terms each template expects to be supplied, with `source` saying where the term is set: `cover_page`, `key_terms`, `order_form`, `statement_of_work` or `business_terms`. In the Markdown these terms appear as `<span class="coverpage_link">Customer</span>` and similar. `cover_page_placeholders` lists the bracketed blanks in a cover page, such as `[Fill in state]`.

| id | Agreement |
| --- | --- |
| `mutual-nda` | Mutual Non-Disclosure Agreement |
| `cloud-service-agreement` | Cloud Service Agreement |
| `data-processing-agreement` | Data Processing Agreement |
| `professional-services-agreement` | Professional Services Agreement |
| `service-level-agreement` | Service Level Agreement |
| `business-associate-agreement` | Business Associate Agreement |
| `software-license-agreement` | Software License Agreement |
| `partnership-agreement` | Partnership Agreement |
| `pilot-agreement` | Pilot Agreement |
| `design-partner-agreement` | Design Partner Agreement |
| `ai-addendum` | AI Addendum |

## License and attribution

These agreements are by [Common Paper](https://commonpaper.com) and are used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see `LICENSE.txt`. The files here are unmodified copies, renamed; each entry in `catalog.json` links to its source repository and commit. This license applies to the files in this folder, not to the rest of the repository.
