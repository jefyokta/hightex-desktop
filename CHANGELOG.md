# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Candidate 1.9.0 preparation

- Prevent navigation-only empty-chapter normalization from creating repeated recovery copies; retain intentional edits and undo restoration.
- Share empty-chapter source normalization between the editor and immutable capture.
- Keep unexpected cloud-sync details on the server and surface a diagnostic reference in desktop notices.
- Add an editor storage/version summary for workspace, external file, checked cloud version and submission receipts.
- Add structured revisions to the companion web review flow, with immutable source choices, recipient authorization and explicit retry/version handling.
- Simplify the shared branch/submission comparator around rendered documents, change navigation and optional details.
- Navigate separate changed passages within a chapter before moving to the next chapter, keeping both document versions at the paired passage.
- Preserve desktop and web revision drafts on the same device/profile; reconcile uncertain requests before an explicit retry.
- Prioritize ready revisions and pending submissions in the advisor web dashboard, with direct links to the work.
- Include ready revisions in the desktop advisor queue even after a submission is reviewed, with direct access to its revision panel.
- Link the student web dashboard to open revision work or advisor setup, and contain the activity calendar on narrow screens.
- Add Continue writing to the local document list using recently updated authored documents, including offline access.
- Reopen documents at their last successfully displayed chapter using a workspace-local preference, preserving explicit chapter links and authored content.
- Name new autosave recovery branches with their creation date and time while preserving existing deduplication and edited copies.
- Open changes since submission from a local document's actions, select its recipient when needed, and refresh stale comparisons without changing source data.
- Use the review client's session identity for submission history in version summaries, separately from the cloud binding session.
- Offer an optional saved-document check before submission, sharing scanner and existing completeness rules; source changes invalidate the result without adding scanner gates.
- Include unresolved document resources, empty configured sections and outstanding author revisions in that check; open findings at their source and refuse stale position selection.
- Decode saved-document images through the shared content view, report invalid links and font-load failures, and release inspection resources on completion or cancellation.
- Cancel delayed finding navigation after user interaction or a newer request; preserve the caret and route unexpected navigation failures through the existing report action.
- Link the student desktop dashboard directly to active revision work, refresh that work on return, and keep local documents available while the server summary loads.
- Add development doctor, login-capable demo data, and isolated HTTP/browser workflow checks.
- Add optional Electron/SQLite in-memory compatibility and loopback port checks to the development doctor.
- Add a combined development launcher reusing existing desktop/Composer scripts, separate web/desktop Vite ports, and stop the owned stack when a service exits.
- Show the target document title in Continue writing and use readable titles with usage warnings when deleting references.
- Highlight changed words in paired text paragraphs and headings without replacing authored formatting or document identities.
- Keep one Export button in the toolbar, move export progress/cancellation into a blocking modal, and show background layout work as a small toolbar indicator.
- Offer concise document error notifications with source/retry actions and separate details; preserve unexpected-error causes and explicit reporting.
- Track the desktop dependency lockfile and use the same pinned Bun runtime and frozen installs in test/release workflows.

This is unreleased work. Web revisions require the companion server update.
The replacement PDF path remains experimental. See [testing and verification](docs/contributors/testing.md)
and [workflow compatibility](docs/contributors/guidance-revisions.md) for verification
limits and deployment requirements. Local macOS ARM64 candidate smoke checks
cover save/reopen/recovery and a native PDF fixture; other platform/distribution
checks and broader PDF acceptance remain open. See the
[1.9.0 release checklist](docs/contributors/releases.md).



### ♻️ Refactor


- **files:** Centralize document save and recovery ownership

- **cloud:** Separate document transfers from remote UI

- **settings:** Share controls and type config section patches

- **editor:** Isolate document settings drafts and fields

- **comparison:** Share document diff models and presentation



### ✅ Testing


- **editor:** Keep pagination fixture window hidden



### ✨ Features


- **citations:** Search local and Zotero references and protect usage

- **guidance:** Add anchored revision requests and replies

- **submissions:** Compare drafts and consecutive submissions

- **references:** Show citation and object usage in documents

- **advisor:** Prioritize supervision in dashboard navigation



### 🐛 Bug Fixes


- **editor:** Preserve subscript and superscript across chapter schemas

- Keyword creation in pagination mode



## [1.6.1] - 2026-11-21



### ✅ Testing


- **pdf:** Add opt-in single-job native print experiments



### ✨ Features


- **pdf:** Show export progress, elapsed time and cancellation

- **files:** Protect source saves and preserve local drafts for recovery

- **editor:** Add file save menu and recovery management UI



### 🐛 Bug Fixes


- **indexes:** Render text dot leaders and bold top-level TOC entries

- **templates:** Increase approval committee spacing within one page

- **splash:** Fit the full welcome screen without scrolling



## [1.6.0] - 2026-11-20



### ♻️ Refactor


- Centralize application language context

- Reorganize compiler and editor model



### ✅ Testing


- Update editor and PDF coverage



### ✨ Features


- Add experimental document engine and PDF export

- Redesign live editor pagination

- Improve lecturer cloud workspaces

- Refresh application interface and navigation



### 🐛 Bug Fixes


- Avoid router error due to missing ref target



### 🔧 Miscellaneous


- Update app configuration and shared utilities

- Checkpoint editor and PDF export before single-pass prototype



## [1.5.0] - 2026-11-13



### ✨ Features


- Named window

- Experimental pagination

- Add experimental editor pagination



### 🐛 Bug Fixes


- Align table of contents and page margins

- Add kaprodi signature to internship approval sheet

- Correct TOC numbering and figure shortcuts

- **editor:** Equation numbering



### 📝 Documentation


- Product faq

- **contributor:** Add practice

- Document experimental pagination



### 🔧 Miscellaneous


- Ignore local dev info



## [1.4.4] - 2026-11-10



## [1.4.3] - 2026-11-10



### ✨ Features


- **onboarding:** Add first-run workspace welcome

- **i18n:** Localize interface and add language selection



### 🐛 Bug Fixes


- **workspaces:** Move identity into Electron and restart safely in dev



### 📝 Documentation


- Explain iframe IPC boundaries



### 🔧 Miscellaneous


- Ignore local sharing session artifacts



## [1.4.2] - 2026-11-09



### ✅ Testing


- Align editor and deep-link fixtures with profile isolation



### ✨ Features


- **updater:** Add OS facade and staged macOS app replacement



### 🎨 Styling


- **workspaces:** Normalize active profile background utility



### 🐛 Bug Fixes


- **forms:** Handle empty document lists and clear stale selections

- **editor:** Separate branch actions and keep dialogs within viewport

- **guides:** Allow skipping unavailable steps and follow nested dialogs

- **preview:** Read workspace identity from same-origin parent frames

- **branches:** Exclude shared identity from merge conflict revisions

- **pdf:** Freeze workspace identity for each document export

- **updater:** Preserve cancellation and retry after installer failures



### 📝 Documentation


- Record release regression audit and validation limits



## [1.4.1] - 2026-11-08



### ✨ Features


- Add workspace deletion



### 🐛 Bug Fixes


- Support preview without Electron preload

- Keep branch guide and comparison legible



### 🔧 Miscellaneous


- Update dependencies within compatible ranges



## [1.4.0] - 2026-11-08



### ✨ Features


- Add local document branches

- Compare

- Isolate workspace profiles

- Isolate workspace profiles

- Share form drafts across workspace

- Add branch comparison view

- Refresh migration flow and add release 1.4 guides



### 🐛 Bug Fixes


- Alias comparison emited because their document id



### 📝 Documentation


- Expand contributor architecture and design guides



### 🔄 Updates


- Move profile setting into it's page



### 🔧 Miscellaneous


- Ignore contributor planning documents



## [1.3.3] - 2026-11-07



### ✨ Features


- Appearing profile form in first install



## [1.3.2] - 2026-11-07



### ♻️ Refactor


- Move files in service folder



### 🐛 Bug Fixes


- Refactor lecturer directory to model

- Multiple colgroups generated by pagedjs



## [1.3.1] - 2026-11-06



### ✨ Features


- Cloud cv editor



### 🐛 Bug Fixes


- Profile pict endpoint and token issue



## [1.3.0] - 2026-11-05



### ✨ Features


- Form generation

- Migrate examination committee assignments to profiles

- Add offline lecturer directory and profile-based selections

- Add guides for future release(1.3.0)

- Improve offline category recovery and archive saves

- Expand guided tours with theme-aware focus

- Manual lecturer directory

- Allow authenticated users to fetch lecturers from cloud



### 🐛 Bug Fixes


- Protocol error while imprting document

- Preserve table rows and paragraphs during pagination



### 🔧 Miscellaneous


- Prepare version 1.2.1 and update work tracking



## [1.2.1] - 2026-11-02



### 🐛 Bug Fixes


- Invalid guides (damn u codex)



## [1.2.0] - 2026-11-02



### ♻️ Refactor


- **main:** Server url and application.dev



### ✨ Features


- **editor:** Improve chapter navigation, references, and alias ordering

- Ui guide



### 🐛 Bug Fixes


- Add margin into ol that has h2 in next sibling

- Avoid toast update info showin after canceled

- Dean and kaprodi space removed due to it's className

- Prevent new document menu overlapping row actions

- If target is hightex server, token will be provided

- Italic in variable

- Resize table is fixed



### 👷 CI


- Add env variable for local server



### 🔄 Updates


- Remodel ui



## [1.1.2] - 2026-10-28



### ✨ Features


- Open in hightex from external app support



## [1.1.1] - 2026-10-27



### ✨ Features


- **Breaking:** **submission:** Require explicit advisor recipients



## [1.1.0] - 2026-10-27



### ♻️ Refactor


- **compiler:** Initialize error interception and support synchronous resolvers

- Adopt HighTex libraries and remove legacy scanner and importer runtimes

- Citation component



### ✨ Features


- **editor:** Add scanner navigation and configurable column resize guides

- Mod+s for save



### 🐛 Bug Fixes


- Update aliast list lineheight into 1.5

- Table content vertical alignment

- **scanner:** Preserve inline nodes in punctuation scans

- **citation:** Avoid reformatting references on BibTeX input

- **editor:** Prevent content loss during chapter loading

- **pdf:** Stabilize rendering and isolate export requests

- Avoid displayin an error cite



### 🔄 Updates


- Splash

- Scanner

- Splash

- Splash



### 🔧 Miscellaneous


- Isolate independent libraries from desktop Git and tooling



## [1.0.0] - 2026-10-21



### Codex-step


- Profile refactor

- Submission and review

- Cloud documents refactor



### Updates


- **file:** Opening .hightex file now will open a window editor for it



### Wip


- First step moving to file based

- Deeplink



### ✨ Features


- Linking file and save in editor

- Submission

- Login via browser



### 🐛 Bug Fixes


- Prevent open editor in main window

- Unparsed italic title in editor setting

- Open file .hightex now support new schema

- **save:** Error while saving to directoty that doesnt extists now auto create the directories

- Copy and paste cite



### 🔄 Updates


- Remote page



## [0.9.0] - 2026-10-07



### ✨ Features


- **editor:** Standalone editor's window

- Cloud documents



### 🐛 Bug Fixes


- Prevent overwriting existing documents on import

- **paginate:** Fix overdotted h3

- Update tjsn-parser

- Prevent document being deleted while document is editing

- Add abstracts pages in intern sheet



### 🔄 Updates


- Navigation behavior in editor

- Add contributor



## [0.8.0] - 2026-10-01



### ✨ Features


- **editor:** Scanner in editor

- Feat(): unfigured now clickable and go to the target node when its clicked



### 🐛 Bug Fixes


- **images:** New uploaded images using hashed name instead of a uuid name #54

- Auto reload editor when config changed



### 🔄 Updates


- Application icon updated

- Temporary disable editor comment feature



## [0.7.5] - 2026-09-29



### ✨ Features


- **editor:** Note mark

- **docs:** Add another alternative installation for macOs

- **editor:** Common symbols as default varibale #46

- Multi select for zotero and documents

- **citation:** Import from doi link

- **error:** Restore manual reporting fallback

- **cite:** Multi cite support #52 and deprecated manual overriding citation

- **paginate:** Paginate version support multi citation



### 🐛 Bug Fixes


- Unsupported webp to clipboard

- **theme:** Paper color now dynamic

- Use advisor NIP in university validity sheet

- **editor:** Remove padding at citation component

- **error:** Open issue page through Electron API

- **editor:** Unfigured image in editor now equivalent with paginated version

- **variable:** Prevent global symbols being overrided



### 📝 Documentation


- Add symbol variable documentation



### 🔄 Updates


- **paginate:** Ignoring note in pdf/previewer



## [0.7.4] - 2026-09-25



### 🐛 Bug Fixes


- Prevent editor view being accessed before view mounted



## [0.7.3] - 2026-09-24



### ✨ Features


- **file:** Add apis to open file/folder

- **error:** Timeout error and suggest to open render log file

- **editor:** Alias creation directly in editor

- **editor:** Experimental comment in editor

- **docs:** Add more users docs



### 🐛 Bug Fixes


- Typo docorator -> decorator

- **preview:** Remove zoom due to unmatches preview with actual output

- **document:** Increasing content's max width due to margin changes



## [0.7.2] - 2026-09-23



### ✨ Features


- **docs:** Docs for user and contributors



### 🐛 Bug Fixes


- **model:** Change constructor.name to tableName because we wont keep the class name on build output



## [0.7.1] - 2026-09-21



### ✨ Features


- **editor:** Alias hint

- **config:** Add export timeout option



### 🐛 Bug Fixes


- **sqlite:** Avoid missing table name of model



## [0.7.0] - 2026-09-21



### ✨ Features


- **editor:** Keyword creation directly in editor and placeholder

- **editor:** Add .ht option in download button at editor page

- Add feedback in every action

- **dev:** Type for translator key

- **ui:** Enhance pdf export progress bar and success toast

- **ui:** Add contributors list

- **editor:** Add aliases creation and aliases list

- Add confirmation before deleting a document

- Cv/bibliography

- **pageinate:** Cv/bibliography added



### 🐛 Bug Fixes


- **editor:** Fix creating table from navbar button generate error

- **sheet:** Update intern sheets

- **types:** Add missing openPath and showInFolder to FileApi

- Replace hardcoded error/toast strings with translation keys



### 🔄 Updates


- **page:** Page margin updated from 3-3-4-4 to 3-3-4-3

- **Breaking:** **file:** Snapshot file extension updated from htx to hts



## [0.6.1] - 2026-09-18



### ✨ Features


- **editor:** Auto fix for deprecated nodes



### 🐛 Bug Fixes


- H4 now has no indent and margine left



### 🔧 Miscellaneous


- Release 0.6.1



## [0.6.0] - 2026-09-17



### ✨ Features


- Auto dotted name ex: jepi okta mipa -> jepi okta mipa.

- Givin feedback after copying any refs

- **editor:** Implement find and replace feature

- #19 add second advisor option

- **artifact:** Now artifact save categories backup #30

- **editor:** Equation ref

- **paginated:** Equation and attachment ref added

- **core:** Save tiptap content error #34



### 🐛 Bug Fixes


- Showing all variables when only '\' typed

- Scroll on zotero modal

- Add tooltips for find and replace, register extension to chapter, and add navbar button

- **#21:** Unhardcode kaprodi dan dekan

- Handle optional advisor profile and remove fallback signatories

- Restore default fallback signatories in validity and consent sheets

- Decrase margin between nested lists and fix rowspanned table header border-bottom

- Decrase margin between nested lists and fix rowspanned table header border-bottom

- **paginated:** Fix unconsistent styiling between editor and final document

- Fix paginated unrowspaned cell and vertical borders

- Cell in first row in table of figure table now automatically convert to table heade

- **paginate:** Typo DAFTAR ISI -> DAFTAR PUSTAKA

- Validity layout fixed

- Unloaded katex css is fixed



### 🔄 Updates


- Add option to show editor's scrollbar

- Lang support almost complete

- Scrollbar's color is depend on application mode

- Grid node removed, use standalone table instead

- Math block now available in navbar

- Add scrollbar into sidebar tab

- **paginated:** Every cells in row should be a th to be a header row



## [0.5.1] - 2026-09-13



### 🔧 Miscellaneous


- Chore():release v0.5.1



## [0.5.0] - 2026-09-13



### ✨ Features


- **lang:** Partially support



### 🐛 Bug Fixes


- **intern-doc:** Presentation sheet not included anymore



## [0.4.1] - 2026-08-16



### 🐛 Bug Fixes


- Model names is changed when its built, so we cant use grammar based on its contructor name

- Including category when updating document data



### 🔧 Miscellaneous


- Release 0.4.1



## [0.4.0] - 2026-08-11



### 🔄 Updates


- Support intern report



## [0.3.6] - 2026-07-15



## [0.3.5] - 2026-07-15



## [0.3.4] - 2026-07-15



### ✨ Features


- Add keyboard shorcut for chapter navigating



### 🐛 Bug Fixes


- Remove blank pages that broke the pages measurenment in splitter feature

- Prevent unexpected blank pages during PDF generation

- Chapter heading automatically update when it's scheme updated



## [0.3.3] - 2026-07-10



### ✨ Features


- Add progress text in splitter progress

- Add forms page as placeholder for next update



### 🐛 Bug Fixes


- Typo text status  while splitter running

- Split document now splitting correctly



## [0.3.2] - 2026-07-08



### 🐛 Bug Fixes


- Variable value didnt updated immediately in editor when updating variable

- Enchant error message in splitter job



## [0.3.1] - 2026-07-08



### ✨ Features


- Add watermarked pdf option

- Split feature for uploading to repository



### 🐛 Bug Fixes


- Fixtables running when table extenstion is not registered to chapter editor

- Correct typo in override local features error message



### 🔄 Updates


- Nim/nip using identity_number instead of splitted email

- Add decorator and sending error to renderer



## [0.2.0] - 2026-07-05



### ✨ Features


- Add fix table option

- Add cli stripped utilites

- Add title and highligt in editor toolbar



### 🔧 Miscellaneous


- Update changelog



## [0.1.0] - 2026-07-03



### ✨ Features


- Variable in editor

- Create custom variables



### 🐛 Bug Fixes


- Import document depends on it version

- Throwing error when inputing static varname instead of returning it



## [0.0.15] - 2026-07-03



### 🐛 Bug Fixes


- Catch error on application started due to no network connection

- Protocol not spawned in cli mode



## [0.0.14] - 2026-07-02



### 🐛 Bug Fixes


- Report message, and silent pdf generation error



## [0.0.11] - 2026-07-01



## [0.0.10] - 2026-06-28



## [0.0.9-beta] - 2026-06-28



## [0.0.9] - 2026-06-28



## [0.0.8] - 2026-06-28



## [0.0.7] - 2026-06-28



### ✨ Features


- Add image convertion while importing



## [0.0.5] - 2026-06-26



## [0.0.4] - 2026-06-26



### 🐛 Bug Fixes


- Logout modal



## [0.0.1] - 2026-06-25



### #feat


- Grid, a table outside figure



### Image


- Move to webp



### Rename


- Where builder to query builder



### ✨ Features


- Static chapter builder added

- Wip variable



### 🐛 Bug Fixes


- Images in attachment



### 🔄 Updates


- No more attachment in pdf file



