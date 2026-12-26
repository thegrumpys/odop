# AGENTS.md

This file provides instructions and guidelines for AI coding agents working with this Node.js, Express, and React application.

## Project Overview

This is a full-stack web application built using:
- **Frontend:** React.js for the user interface.
- **Backend:** Node.js with Express.js for the server-side logic and API.
- **API:** RESTful API served by Express.js.
- **Database:** MySQL https://www.mysql.com/ with four tables: design, log_usage, user, and token.

## Project Structure

The project follows a standard structure to separate frontend and backend concerns:
- **Frontend:** 'client' directory starting with the file 'public/index.html.
- **Backend:** '/' (root) directory starting with the file 'server.js'.
- **Utilities:** scripts can create and query the size of the database.

## Coding Standards and Style Guidelines

Please adhere to the following standards when contributing code:
- **JavaScript:** Do not reformat the source programming. Use a 2‑space indent.
- **React:**  Follow common React best practices. React components live under /src/components
- **API Endpoints:** Design clear and consistent RESTful API endpoints.
- **Comments:** Provide clear and concise comments.
- **Naming Conventions:** Use descriptive and consistent naming.

## Testing Requirements

- **Frontend:** Write unit tests for React components using Jest https://jestjs.io/ and integration tests. To run: "cd client; npm test"
- **Backend:** Write unit and integration tests for API endpoints and server-side logic using Mocha https://mochajs.org/, chai, and chai-http. To run: "npm test"
- **Run Tests:** Ensure all tests pass before submitting changes.

## Workflow Instructions

- **Pull Requests:** Do not open pull requests for this repository.
- **Commits:** The user handles check-ins. Leave changes unstaged and uncommitted for the user.

## Quality Assurance

- **Verification:** Always verify that your changes are complete and correct after making modifications. Do not assume a task is finished without confirming the results.
- **Cross-checking:** When renaming variables, file names, or references, search the entire workspace to ensure all occurrences have been updated.
- **Final Checks:** Perform a final verification at the end of each task to confirm completion before reporting results.

## Project-Specific Notes

- Connect to database using mysql2 and axios when and where possible.
- Use environment variables: FRONT_URL, JAWSDB_URL, and JAWSDB_TEST_URL for database access.
- Deploy to Heroku

**Note:** Instructions in this file should be prioritized based on the deepest nested `AGENTS.md` file.
