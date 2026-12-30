# LeetPush

A Chrome extension that saves your accepted LeetCode solutions to GitHub.

## Features
- Asks before pushing, with space for notes and time and space complexity
- Saves the code, question, difficulty, topics, results and a runtime graph
- Sorts problems into folders by topic
- Keeps the solutions repo README updated with your progress and revision list
- Optional AI complexity estimate (needs your own Anthropic API key)

## Install
1. Download this repository (Code > Download ZIP) and unzip it.
2. Open `chrome://extensions`, turn on Developer mode and click **Load unpacked**. Choose the folder.
3. Create a repository for your solutions (not this one). Private is recommended.
4. Create a fine-grained GitHub token limited to that repository, with **Contents: Read and write**.
5. Click the LeetPush icon and save the repository (`username/repo`) and token.
6. Refresh LeetCode and submit a solution. The panel appears after it is Accepted.

## Privacy
Your token and API key are stored in Chrome's local extension storage. They are sent only to GitHub and Anthropic respectively. If you use the estimate button, your code is sent to Anthropic.

## Note
Not affiliated with LeetCode. It relies on LeetCode's internal requests, so a site change can break it.
