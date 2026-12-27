# How to write notes people can read

This is the one guide for every Global Energy Monitor researcher repo: power plants (`gogpt-researcher`), pipelines (`pipelines-researcher`), LNG carriers (`lng-carriers-researcher`), LNG terminals (`lng-terminals-researcher`), and refineries (`refineries-researcher`). Change a general rule here, never in a copy. Each repo's own docs hold only what is special to that tracker, such as its jargon list, its machine fields, and the checks its scripts run.

It covers everything an agent or its tooling writes for a person: the researcher notes at the bottom of a review card, action lines, questions, evidence files, country notes, quality check memos, escalations, and the text a subagent hands back.

First set by Baird on 2026-10-02 for the power plant tracker, and moved here on 2026-12-23 so that all the trackers refer to the same text.

## The rule

Write the way a careful colleague would explain it across a desk. Plain words, short full sentences, one idea per sentence. A researcher who has never seen the repo should read a note once and know what is proposed, what each source says, where to find it, and what to do.

## The layout of a note

Lay the note out so it can be scanned (Baird 2026-11-06).

1. **A short first paragraph that says what this is.** One to three sentences that name the column or topic and the values. "I suggest changing the length from 44.3 km to 27.5 miles." When nothing changes: "The value stays 2,700 million cubic feet per day. I suggest adding two sources for it." The review page may preview only this paragraph, so it has to stand on its own.
2. **Then one labeled section per value or topic.** The label sits on its own line. Typical labels: "Where to find it", "What the sources say", "Capacity", "Status and start year", "Owner", "Why", "Why the sources differ", "What I could not find", "Watch out". Use only the ones the note needs.
3. **Under each label, short lines that start with "- ".** One fact or one source per line.
4. **A blank line between sections.**

Use real line breaks inside the note text (`\n` in JSON). Never write one block of text. The review pages keep the line breaks and turn each web address into a link. A note with a single fact and a single source can be one short paragraph with no sections.

## What goes in it

- **Say what the source says, then what it means.** "The Maryland Public Service Commission order from March 2026 says the plant began commercial operation in February 2026. So the start year is 2026." Not: "Primary regulatory source confirms COD; stage start_year=2026."
- **Name sources by what they are**, not by role labels. "a Constellation press release from March 2026", "the EIA-860M table for July 2026", "a Baltimore Sun article". Avoid "primary source" or "regulatory filing" as a stand-in for the actual document.
- **Every source a note names comes with its full URL**, written out right after the name (Baird 2026-10-22). The researcher needs it to check the claim or paste it into a source box. A source with no live link, such as a saved copy, says so and names the link that is cited instead.
- **Every value comes with where to find it** (Baird 2026-11-06). A researcher must be able to open the link and land on the value without searching. Give the link, the PDF page number (the page of the file, not a printed page number), the section or table name, and the row or sentence that holds the value, with its key words quoted exactly as the source writes them. For a table on a web page or in a workbook, name the sheet, the row by its ID or project name, and the column. This applies to every proposed value, every added row or unit, and every question.
- **Say what the source shows when it differs from the proposed value, and why.** "The queue row reads 238 MW because the study caps what can be sent to the grid. The 249 MW is the equipment size, which is what we record."
- **Say what was not found, in words.** "I could not find a start year for unit 2. The EIA table lists the plant but not this unit, and the owner's website only gives the total capacity." Not: "start_year unresolved; EIA n/a."
- **Never quote or locate something you did not see.** If you did not record the page number or the exact words, open the source again. If it cannot be opened, say that.
- **Every note makes sense read alone** (Baird 2026-10-16). Whole sentences that say what the note is about. No "see above", no "the other line", no fragments. "A no needs a document that states it. None found." became "The database flags this unit because its carbon capture answer has no source. I found no document that says whether the unit has carbon capture, so there is no source to add."
- **A held line says why it is held**, in words.

## The words

- **No repo jargon.** Words like lane, shard, tier, staged, ref, orphan, gate, verifier, colmap, leg, batch names, rule numbers, and field names in code style belong in scripts and docs. If a process fact matters, say it plainly: "The old link is dead, so I kept it and added the new one."
- **No abbreviations the reader might not know.** Spell each one out the first time: commercial operation date, power purchase agreement, floating storage and regasification unit (FSRU), environmental assessment. State and agency names in full on first use. A spelled-out abbreviation is the one good use of parentheses.
- **Plain punctuation.** No em-dashes, no arrows, no slashes between alternatives, no parentheses holding a second thought. Start a new sentence instead.
- **Dates and numbers in full.** "February 2026", "289 MW", "about USD 1.01 billion". Not "Feb-26", "~289", or "$1.01bn".

## Don't send the reader off to do the work

- **Never point to a file on your own computer** (Baird 2026-10-27). The reader does not have it. No `work/...` or `batches/...` paths, no home folders, no saved file names. Cite a web address that shows the claim.
- **Never hand the reader a task you can do** (Baird 2026-10-29). Download the file and read the row yourself, then say what it shows and when you read it.
- **When a person really does have to open a source themselves** (Baird 2026-12-22), because it could not be opened or sits behind a search page or a document portal, the note gives numbered steps for opening it. Name the web address, what to click, exactly what to type and which box it goes in, which document to open by its date and title, and which page holds the value. Try the steps yourself first and say if any step was not tried. A direct link that opens the right list comes first, and the search route is the fallback.

## Actions, recommendations, and questions

- **An action or a recommendation is an instruction a person can follow.** "Set the status of unit GT5 to retired and the retired year to 2024. Add the two links below to the status and retired-year source boxes. Keep the links already there." Never hand the decision back with "the reviewer should decide".
- **A question is one sentence that ends with a question mark**, stays under about 120 characters, and is specific to the record. What the sources say, what you recommend, and everything else each go in their own field where the tracker has them. The power plant tracker's four-part question format is in `gogpt-researcher/docs/reference/notes_style.md`.
- **Name the people behind a claim.** "the Iowa Environmental Council and Sierra Club", never "the intervenors" on their own.

## Before and after

### A pipeline capacity, confirmed with two sources

Before:

> Capacity=2700.00 MMcf/d confirmed exactly (2.7 Bcf/d) by two independent sources. A third, later source (Reuters via Pipeline & Gas Journal, July 2020) describes the pipe as 2.6-bcfd during a specific post-startup event, within ~4% rounding of the recorded figure and consistent with normal operating-vs-nameplate variance; not added as a formal proposed_ref since two independent high-tier refs already meet the target.

After:

> The capacity of Mountaineer XPress stays 2,700 million cubic feet per day. It had no source, so I suggest adding two.
>
> Where to find it
> - The NS Energy project page is at https://www.nsenergybusiness.com/projects/mountaineer-xpress-pipeline-project-west-virginia/. It says the project moves "2.7 billion cubic feet a day". That is the same as 2,700 million cubic feet per day.
> - The Alpha Three project page is at https://www.alphathree.com/projects/mountaineer-xpress-pipeline. It says "the project can transport 2.7 billion cubic feet per day of natural gas through the Appalachian Basin".
>
> Watch out
> - A Reuters story from July 2020, carried by Pipeline and Gas Journal, gives 2.6 billion cubic feet per day. It describes one event after the pipeline started up, so I did not use it.

### A power ship's retirement year

Before:

> Staged deletion: the recorded 2025 planned retirement has passed and the vessel was still supplying Dakar in June-July 2026 (Senelec maintenance/outage announcements carried by APS and PressAfrik — both trace to the same Senelec statement, so one independent origin). No source states a new contract end date (see qa).

After, with the two article links written out where the note names them:

> I suggest clearing the planned retirement year of 2025. The power ship was still supplying Dakar in June and July 2026.
>
> What the sources say
> - Two news sites, APS and PressAfrik, reported Senelec maintenance notices that mention the ship. Both repeat the same Senelec statement, so this counts as one source.
>
> What I could not find
> - No source gives a new contract end date. I have flagged that as a separate question.

### A ship's new name

The KLNGTP Americas example, with what the sources say, why this spelling, and what to watch out for, is in `lng-carriers-researcher/docs/notes_style.md`.

## Machine fields are not notes

Field names, class codes, confidence grades, and every other key a script reads stay exactly as each repo's contract defines them. This guide is about the free text a person reads. If a script looks for a set phrase inside a note, the repo's own docs name the phrase, and it goes on its own line at the end of the note so that the rest still reads plainly.
