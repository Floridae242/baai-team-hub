// Every source file that goes into the application, in the order it is joined. All files of one side share
// one scope, so order matters for values read while loading and for the order event listeners are added.
// `modes` is `uat`, the only build. tests/structure.test.mjs fails if a file is missing here or listed twice.
export const sources = (modes) => {
  return {
    css: [
      'ui/assets/tokens.css', 'ui/styles/style.css', 'ui/knowledge/knowledge-editor.css', 'ui/knowledge/aar.css', 'ui/styles/views.css',
      'ui/styles/flex.css', 'ui/styles/studio.css', 'ui/help/help.css', 'ui/collab/collab.css', 'ui/guide/guide.css', 'ui/admin/admin.css',
      'ui/admin/trash.css', 'ui/admin/logs.css', 'ui/styles/interaction.css',
      'ui/styles/spacing.css',
    ],
    ui: [
      'shared/workspace-return.ts', 'ui/core/common.js', 'ui/core/interaction.js', 'ui/home/home.js',
      'ui/ctc/ctc.js', 'ui/ndp/ndp.js', 'ui/skills/skills.js', 'ui/settings/settings.js', 'ui/core/forms.js',
      'ui/community/community.js', 'ui/knowledge/knowledge.js', 'ui/knowledge/knowledge-editor.js', 'ui/knowledge/aar.js',
      'ui/learning/learning.js', 'ui/knowledge/social.js', 'ui/calendar/calendar.js', 'ui/ctc/ctc-views.js',
      'ui/knowledge/insights.js', 'ui/ctc/history.js', 'ui/ndp/board.js', 'ui/community/filters.js',
      'ui/core/login.js', 'ui/core/state.js', 'ui/calendar/react.js', 'ui/core/react-sections.js', 'ui/core/notice.js', 'ui/core/render.js', 'ui/core/dialogs.js',
      'ui/core/events.js', 'ui/core/submit.js', `ui/core/modes-${modes}.js`, 'ui/collab/evidence.js',
      'ui/learning/portfolio.js', 'ui/learning/react.js', 'ui/settings/flex.js', 'ui/help/help.js', 'ui/help/leaderboard.js',
      'ui/collab/topic.js', 'ui/collab/notices.js', 'ui/learning/profile.js', 'ui/guide/topics-basics.js',
      'ui/guide/topics-content.js', 'ui/guide/topics-work.js', 'ui/guide/topics-people.js', 'ui/guide/topics-admin.js',
      'ui/guide/lessons.js', 'ui/guide/guide.js', 'ui/guide/help-centre.js', 'ui/guide/coach.js',
      'ui/admin/admin.js', 'ui/admin/trash.js', 'ui/admin/logs.js',
    ],
    worker: [
      'shared/workspace-return.ts', 'worker/core/input.ts', 'worker/core/queries.ts', 'worker/core/audit.ts',
      'worker/ctc/updates.ts', 'worker/ndp/proposals.ts', 'worker/skills/skills.ts', 'worker/settings/team.ts',
      'worker/core/bootstrap.ts', 'worker/community/community.ts', 'worker/knowledge/knowledge.ts',
      'worker/knowledge/social.ts', 'worker/knowledge/aar.ts', 'worker/learning/learning.ts', 'worker/knowledge/insights.ts',
      'worker/core/files.ts', 'worker/collab/evidence.ts', 'worker/learning/portfolio.ts',
      'worker/settings/preferences.ts', 'worker/help/requests.ts', 'worker/help/finder.ts',
      'worker/help/leaderboard.ts', 'worker/collab/notifications.ts', 'worker/achievements/awards.ts', 'worker/collab/topics.ts',
      'worker/calendar/calendar.ts',
      'worker/core/hub.ts', `worker/core/modes-${modes}.ts`, 'worker/admin/admin-lists.ts',
      'worker/admin/admin-actions.ts', 'worker/admin/admin-system.ts', 'worker/admin/trash.ts',
      'worker/admin/logs.ts', 'worker/core/auth.ts', 'worker/routes.ts',
      'worker/index.ts',
    ],
  };
};
