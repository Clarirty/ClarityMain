import { z } from 'zod';
import { courseReachesCompany } from './courses/courseReach.js';

export const learningScopeSchema = z.object({
  expected_user_id: z.uuid(),
  expected_company_id: z.uuid(),
});

export const matchesLearningScope = (actor, input) => {
  const parsed = learningScopeSchema.safeParse(input);
  return parsed.success && parsed.data.expected_user_id === actor.id && parsed.data.expected_company_id === actor.company_id;
};

export const learningContextSchema = learningScopeSchema.extend({
  expected_version: z.number().int().nonnegative(),
  goal_summary: z.string().trim().min(10).max(1000),
  project_context: z.string().trim().max(1500).default(''),
  desired_outcome: z.string().trim().max(1000).default(''),
  interested_skill_ids: z.array(z.uuid()).max(12).transform(ids => [...new Set(ids)]),
});

export function isAvailableForLearning(course, companyId) {
  return course.status === 'published' && courseReachesCompany(course, companyId);
}

function currentEvidence({ userId, companyId, profile, diagnostic, asOf }) {
  const completedAt = Date.parse(diagnostic?.completed_at);
  const validUntil = Date.parse(diagnostic?.valid_until);
  return Boolean(profile?.id) && Number.isInteger(profile.revision) && profile.revision > 0 && profile.status === 'approved' && profile.company_id === companyId &&
    Boolean(userId) && Boolean(diagnostic?.id) && diagnostic.user_id === userId &&
    diagnostic?.completed === true && diagnostic.company_id === companyId &&
    diagnostic.profile_id === profile.id && diagnostic.profile_revision === profile.revision &&
    Number.isFinite(asOf) && Number.isFinite(completedAt) && completedAt <= asOf && Number.isFinite(validUntil) && validUntil > asOf;
}

function validScore(expected, diagnostic) {
  const matches = diagnostic?.scores?.filter(score => score.skill_id === expected.skill_id) || [];
  const result = matches.length === 1 ? matches[0] : null;
  return result?.sufficient_evidence === true && Number.isFinite(result.score) && result.score >= 0 && result.score <= 100 &&
    Number.isFinite(expected.target_score) && expected.target_score >= 0 && expected.target_score <= 100 ? result : null;
}

/** La clasificación pertenece a la relación persona-curso y nunca al curso. */
export function evaluateLearningOpportunity({ course, userId, companyId, profile, diagnostic, context, enrollment, asOf = Date.now() }) {
  if (!isAvailableForLearning(course, companyId)) return null;
  const skillIds = new Set(course.skill_ids || []);
  const interests = (context?.interested_skill_ids || []).filter(id => skillIds.has(id));
  const hasEvidence = currentEvidence({ userId, companyId, profile, diagnostic, asOf });
  const roleSkills = profile?.company_id === companyId && profile.status === 'approved' ? profile.expected_skills || [] : [];
  const matchedRoleSkills = roleSkills.filter(skill => skillIds.has(skill.skill_id));
  const gaps = !hasEvidence ? [] : matchedRoleSkills.flatMap(expected => {
    const result = validScore(expected, diagnostic);
    if (!result) return [];
    return result.score < expected.target_score ? [{ skill_id: expected.skill_id, score: result.score, target_score: expected.target_score, gap: expected.target_score - result.score }] : [];
  });
  const completed = enrollment?.status === 'completed';
  const completedBlocks = enrollment?.progress?.completed_block_ids || [];
  const progressPercent = course.lesson_count ? Math.round((completedBlocks.length / course.lesson_count) * 100) : 0;
  const reinforcement = gaps.length > 0 && !completed;
  return {
    course_id: course.id,
    relationship: completed ? 'completed' : reinforcement ? 'reinforcement' : interests.length ? 'recommended' : 'explore',
    is_reinforcement: reinforcement,
    matches_personal_goal: interests.length > 0,
    matched_interest_ids: interests,
    gaps,
    evidence_pending: matchedRoleSkills.length > 0 && (!hasEvidence || matchedRoleSkills.some(expected => !validScore(expected, diagnostic))),
    context_version: context?.version || 0,
    profile_revision: profile?.revision || null,
    diagnostic_id: hasEvidence ? diagnostic.id : null,
    enrollment_id: enrollment?.id || null,
    enrollment_origin: enrollment?.origin || null,
    enrollment_status: enrollment?.status || null,
    progress: enrollment?.progress || { completed_block_ids: [], last_block_id: null },
    progress_percent: completed ? 100 : Math.min(100, progressPercent),
  };
}

export function rankLearningOpportunities(items) {
  const priority = { reinforcement: 0, recommended: 1, explore: 2, completed: 3 };
  return [...items].sort((left, right) => {
    const group = priority[left.relationship] - priority[right.relationship];
    if (group) return group;
    const gap = Math.max(0, ...right.gaps.map(item => item.gap)) - Math.max(0, ...left.gaps.map(item => item.gap));
    return gap || right.matched_interest_ids.length - left.matched_interest_ids.length || left.course_id.localeCompare(right.course_id);
  });
}
