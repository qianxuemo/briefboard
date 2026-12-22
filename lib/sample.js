'use strict';

/** One-click demo project: a deliberately vague brief, like real clients send. */

const SAMPLE = {
  title: 'Campus club event sign-up tool',
  client: 'Student Union (demo)',
  rawText: [
    'Hi! We need a small tool for club event sign-ups, kind of urgent.',
    'Students should be able to browse events and sign up with one click.',
    'There must be a login page, and admins need a search and filter page.',
    'We have old sign-up data in Excel that needs to be imported.',
    'Please export the attendee list as CSV for each event.',
    'Important: do not break the existing member accounts, privacy matters.',
    'Acceptance: test that a student can sign up and cancel without errors.',
    'Verify the CSV export matches the on-screen attendee list.',
    'Delivery deadline is next Friday, with source code and a short readme.',
    'Nice to have: a notification when an event is almost full.',
  ].join('\n'),
};

module.exports = { SAMPLE };
