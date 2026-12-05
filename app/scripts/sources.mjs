// Every source file that goes into the application, in the order it is joined. All files of one side share
// one scope, so order matters for values read while loading and for the order event listeners are added.
// `modes` is `dev` or `uat`. tests/structure.test.mjs fails if a file is missing here or listed twice.
export const sources = (modes) => {
  const uat = modes === 'uat';
  return {
    css: [
      'ui/assets/tokens.css', 'ui/styles/style.css', 'ui/knowledge/knowledge-editor.css', 'ui/styles/views.css',
      'ui/styles/flex.css', 'ui/help/help.css', 'ui/collab/collab.css', 'ui/guide/guide.css', 'ui/admin/admin.css',
      'ui/admin/trash.css', 'ui/admin/logs.css', 'ui/styles/interaction.css',
      ...(uat ? [] : ['ui/styles/modes-dev.css']), 'ui/styles/spacing.css',
    ],
    ui: [
      'shared/workspace-return.js', 'ui/core/common.js', 'ui/core/interaction.js', 'ui/home/home.js',
      'ui/ctc/ctc.js', 'ui/ndp/ndp.js', 'ui/skills/skills.js', 'ui/settings/settings.js', 'ui/core/forms.js',
      'ui/community/community.js', 'ui/knowledge/knowledge.js', 'ui/knowledge/knowledge-editor.js',
      'ui/learning/learning.js', 'ui/knowledge/social.js', 'ui/calendar/calendar.js', 'ui/ctc/ctc-views.js',
      'ui/knowledge/insights.js', 'ui/ctc/history.js', 'ui/ndp/board.js', 'ui/community/filters.js',
      'ui/core/login.js', 'ui/core/state.js', 'ui/calendar/react.js', 'ui/core/notice.js', 'ui/core/render.js', 'ui/core/dialogs.js',
      'ui/core/events.js', 'ui/core/submit.js', `ui/core/modes-${modes}.js`, 'ui/collab/evidence.js',
      'ui/learning/portfolio.js', 'ui/settings/flex.js', 'ui/help/help.js', 'ui/help/leaderboard.js',
      'ui/collab/topic.js', 'ui/collab/notices.js', 'ui/learning/profile.js', 'ui/guide/topics-basics.js',
      'ui/guide/topics-content.js', 'ui/guide/topics-work.js', 'ui/guide/topics-people.js', 'ui/guide/topics-admin.js',
      'ui/guide/lessons.js', 'ui/guide/guide.js', 'ui/guide/help-centre.js', 'ui/guide/coach.js',
      'ui/admin/admin.js', 'ui/admin/trash.js', 'ui/admin/logs.js',
    ],
    worker: [
      'shared/workspace-return.js', 'worker/core/input.js', 'worker/core/queries.js', 'worker/core/audit.js',
      'worker/ctc/updates.js', 'worker/ndp/proposals.js', 'worker/skills/skills.js', 'worker/settings/team.js',
      'worker/core/bootstrap.js', 'worker/community/community.js', 'worker/knowledge/knowledge.js',
      'worker/knowledge/social.js', 'worker/learning/learning.js', 'worker/knowledge/insights.js',
      'worker/core/files.js', 'worker/collab/evidence.js', 'worker/learning/portfolio.js',
      'worker/settings/preferences.js', 'worker/help/requests.js', 'worker/help/finder.js',
      'worker/help/leaderboard.js', 'worker/collab/notifications.js', 'worker/collab/topics.js',
      'worker/calendar/calendar.ts',
      'worker/core/hub.js', `worker/core/modes-${modes}.js`, 'worker/admin/admin-lists.js',
      'worker/admin/admin-actions.js', 'worker/admin/admin-system.js', 'worker/admin/trash.js',
      'worker/admin/logs.js', ...(uat ? [] : ['worker/core/google.js']), 'worker/core/auth.js', 'worker/routes.js',
      'worker/index.js',
    ],
  };
};
