import { contentSchema } from '../portal/validation';
import { contentPreflight, type PreflightIssue } from '../portal/operations';
import { validateDriveReferences } from './drive';
import { normalizeContent } from './content';
import { store } from './store';

export async function preflightContent(input: unknown): Promise<PreflightIssue[]> {
  const parsed = contentSchema.safeParse(input);
  if (!parsed.success)
    return parsed.error.issues.map((issue) => ({
      severity: 'error',
      section:
        (
          {
            catalog: 'pricing',
            extraRate: 'pricing',
            essentials: 'rules',
            preparation: 'rules',
            faqs: 'faq',
            projects: 'portfolio',
            featuredProjectIds: 'portfolio',
            heroProjectIds: 'general',
            gear: 'about',
            heroImage: 'general',
            heroTitle: 'general',
            heroDescription: 'general',
            heroFocal: 'general',
            background: 'general',
            introduction: 'general',
            banner: 'general',
          } as Record<string, string>
        )[String(issue.path[0])] || String(issue.path[0] || 'general'),
      message: `${issue.path.join('.')}: ${issue.message}`,
    }));
  const content = normalizeContent(parsed.data);
  const issues = contentPreflight(content);
  try {
    await validateDriveReferences(content);
    await (await store()).rpc('melody_check_public_rights_preview', { p_content: content });
  } catch (error) {
    issues.push({
      severity: 'error',
      section: 'portfolio',
      message: error instanceof Error ? error.message : 'Ảnh chưa đủ quyền xuất bản.',
    });
  }
  return issues;
}
