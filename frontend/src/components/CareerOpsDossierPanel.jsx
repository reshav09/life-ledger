import { useState } from 'react';

export default function CareerOpsDossierPanel({ dossier, activeSubTab = 'audit', onChangeSubTab }) {
  const [copiedKey, setCopiedKey] = useState('');

  if (!dossier) return null;

  const {
    hitl_guarantee,
    summary,
    block_a_entity_and_comp,
    block_b_requirements_matrix = [],
    block_b_gaps_mitigation = [],
    block_c_level_strategy,
    block_e_pitch_angle,
    block_g_legitimacy_guard,
    block_h_application_answers = [],
    beyond_cv
  } = dossier;

  function copyText(text, key) {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2000);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Sub-navigation strip */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderBottom: '1px solid var(--hairline)', paddingBottom: 10 }}>
        {[
          { id: 'audit', label: '🛡️ Blocks A–H Audit' },
          { id: 'deep', label: '🔬 6-Axis Deep Research' },
          { id: 'outreach', label: '✉️ LinkedIn & Email Drafts' }
        ].map(t => (
          <button
            key={t.id}
            type="button"
            className="btn btn-sm"
            onClick={() => onChangeSubTab && onChangeSubTab(t.id)}
            style={{
              fontSize: 12,
              fontWeight: activeSubTab === t.id ? 700 : 500,
              background: activeSubTab === t.id ? 'rgba(221, 118, 39, 0.16)' : 'rgba(255,255,255,0.03)',
              color: activeSubTab === t.id ? '#dd7627' : 'var(--ink-soft)',
              border: activeSubTab === t.id ? '1px solid rgba(221, 118, 39, 0.45)' : '1px solid var(--hairline)'
            }}
          >
            {t.label}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', fontSize: 11, color: '#34d399', display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
          🟢 HITL Draft-Only
        </span>
      </div>

      {/* AUDIT TAB (Blocks A–H) */}
      {activeSubTab === 'audit' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Summary Banner */}
          <div style={{
            padding: '12px 14px',
            borderRadius: 10,
            background: 'linear-gradient(135deg, rgba(221, 118, 39, 0.08), rgba(52, 211, 153, 0.06))',
            border: '1px solid rgba(221, 118, 39, 0.28)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10
          }}>
            <div>
              <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#dd7627', fontWeight: 700 }}>
                Career-Ops Verdict · {summary?.archetype}
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink)', marginTop: 2 }}>
                {summary?.verdict} <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)' }}>({summary?.target_fit})</span>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#dd7627' }}>{summary?.score_5} / 5.0</div>
              <div style={{ fontSize: 11, color: 'var(--ink-faint)' }}>Normalized ({summary?.score_100}/100)</div>
            </div>
          </div>

          {/* Block A: Entity, Comp Reliability & CTC Reality */}
          {block_a_entity_and_comp && (
            <div style={{ border: '1px solid var(--hairline)', borderRadius: 10, padding: '12px 14px', background: 'rgba(255,255,255,0.015)' }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-faint)', marginBottom: 8 }}>
                Block A · Hiring Entity & Compensation Reliability
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, fontSize: 12.5 }}>
                <div>
                  <span style={{ color: 'var(--ink-faint)' }}>Entity Type: </span>
                  <strong style={{ color: 'var(--ink)' }}>{block_a_entity_and_comp.companyType}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--ink-faint)' }}>Comp Reliability: </span>
                  <strong style={{ color: block_a_entity_and_comp.compReliability === 'High' ? 'var(--green)' : '#fbbf24' }}>
                    {block_a_entity_and_comp.compReliability}
                  </strong>
                </div>
                <div>
                  <span style={{ color: 'var(--ink-faint)' }}>Range: </span>
                  <strong style={{ color: 'var(--green)' }}>{block_a_entity_and_comp.ctcRangeDisplay}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--ink-faint)' }}>Work Auth: </span>
                  <strong>{block_a_entity_and_comp.workAuthStatus}</strong>
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', marginTop: 8, lineHeight: 1.5 }}>
                <strong>CTC Caveat:</strong> {block_a_entity_and_comp.ctcCaveat} {block_a_entity_and_comp.compNote}
              </div>
            </div>
          )}

          {/* Block B: Importance-Tiered Requirements Matrix */}
          <div style={{ border: '1px solid var(--hairline)', borderRadius: 10, padding: '12px 14px', background: 'rgba(255,255,255,0.015)' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-faint)', marginBottom: 8 }}>
              Block B · Requirements vs Verified Profile Evidence
            </div>
            {block_b_requirements_matrix.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>No structured skills detected in this posting yet. Use "Edit" or full JD text to inspect granularly.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--hairline)', color: 'var(--ink-faint)', textAlign: 'left' }}>
                      <th style={{ padding: '6px 8px' }}>Requirement</th>
                      <th style={{ padding: '6px 8px' }}>Importance</th>
                      <th style={{ padding: '6px 8px' }}>Basis</th>
                      <th style={{ padding: '6px 8px' }}>Match & Verified Proof</th>
                    </tr>
                  </thead>
                  <tbody>
                    {block_b_requirements_matrix.map((row, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--hairline)' }}>
                        <td style={{ padding: '7px 8px', fontWeight: 600, color: 'var(--ink)' }}>{row.requirement}</td>
                        <td style={{ padding: '7px 8px' }}>
                          <span style={{
                            fontSize: 10.5,
                            padding: '2px 6px',
                            borderRadius: 6,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            background: row.importance === 'critical' ? 'rgba(239,68,68,0.14)' : row.importance === 'high' ? 'rgba(251,191,36,0.14)' : 'rgba(148,163,184,0.14)',
                            color: row.importance === 'critical' ? '#ef4444' : row.importance === 'high' ? '#fbbf24' : 'var(--ink-soft)'
                          }}>
                            {row.importance}
                          </span>
                        </td>
                        <td style={{ padding: '7px 8px', fontSize: 11, color: 'var(--ink-faint)' }}>{row.evidence_basis}</td>
                        <td style={{ padding: '7px 8px' }}>
                          <div style={{ fontWeight: 600, color: row.match_status === 'strong' ? 'var(--green)' : row.match_status === 'partial' ? '#fbbf24' : '#ef4444' }}>
                            {row.match_label}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--ink-soft)', marginTop: 2 }}>{row.proof_point}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Gaps & Concrete Mitigation */}
            {block_b_gaps_mitigation.length > 0 && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed var(--hairline)' }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fbbf24', marginBottom: 6 }}>
                  ⚠️ Interview Risks & Gap Mitigation Strategy
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {block_b_gaps_mitigation.map((g, i) => (
                    <div key={i} style={{ fontSize: 12, padding: '8px 10px', borderRadius: 8, background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.2)' }}>
                      <div><strong>{g.skill}</strong> ({g.severity}): {g.interview_risk}</div>
                      <div style={{ color: 'var(--ink-soft)', marginTop: 3 }}><strong>Mitigation:</strong> {g.mitigation_plan}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Block C & E: Level Strategy & Pitch Framing */}
          {block_c_level_strategy && (
            <div style={{ border: '1px solid var(--hairline)', borderRadius: 10, padding: '12px 14px', background: 'rgba(255,255,255,0.015)', fontSize: 12.5, lineHeight: 1.55 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-faint)', marginBottom: 6 }}>
                Block C & E · Level Positioning & Framing Angle
              </div>
              <div><strong>Detected Level:</strong> {block_c_level_strategy.detected_level} (Natural: {block_c_level_strategy.candidate_natural_level})</div>
              <div style={{ marginTop: 4 }}><strong>Pitch Strategy:</strong> {block_c_level_strategy.pitch_senior_without_lying}</div>
              <div style={{ marginTop: 4, color: 'var(--ink-soft)' }}><strong>Downlevel / Bond Defense:</strong> {block_c_level_strategy.downlevel_or_bond_defense}</div>
              {block_e_pitch_angle && <div style={{ marginTop: 4, color: '#60a5fa' }}><strong>Core Angle:</strong> {block_e_pitch_angle}</div>}
            </div>
          )}

          {/* Block G: Posting Legitimacy & Repost/Scam Guard */}
          {block_g_legitimacy_guard && (
            <div style={{ border: '1px solid var(--hairline)', borderRadius: 10, padding: '12px 14px', background: 'rgba(255,255,255,0.015)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-faint)' }}>
                  Block G · Posting Legitimacy, Repost & India Scam Guard
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: block_g_legitimacy_guard.legitimacyTier.startsWith('High') ? 'var(--green)' : '#fbbf24' }}>
                  {block_g_legitimacy_guard.legitimacyTier} ({block_g_legitimacy_guard.atsVendor})
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(block_g_legitimacy_guard.signals || []).map((sig, i) => (
                  <div key={i} style={{ fontSize: 12, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <span>{sig.severity === 'ok' ? '✅' : sig.severity === 'high' ? '🚨' : '⚠️'}</span>
                    <span style={{ color: 'var(--ink-soft)' }}>{sig.observation}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Block H: Draft Application Answers */}
          {block_h_application_answers.length > 0 && (
            <div style={{ border: '1px solid var(--hairline)', borderRadius: 10, padding: '12px 14px', background: 'rgba(255,255,255,0.015)' }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-faint)', marginBottom: 8 }}>
                Block H · Application Form Answers (Fact-Grounded Drafts)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {block_h_application_answers.map((ans, i) => (
                  <div key={i} style={{ background: 'var(--input-bg)', borderRadius: 8, padding: '10px 12px', border: '1px solid var(--hairline)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <strong style={{ fontSize: 12, color: 'var(--ink)' }}>{ans.question}</strong>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ fontSize: 11, padding: '2px 8px' }}
                        onClick={() => copyText(ans.draft_answer, `h-${i}`)}
                      >
                        {copiedKey === `h-${i}` ? '✓ Copied' : 'Copy'}
                      </button>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-soft)', lineHeight: 1.5 }}>{ans.draft_answer}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* DEEP RESEARCH TAB */}
      {activeSubTab === 'deep' && beyond_cv && (
        <div style={{ border: '1px solid var(--hairline)', borderRadius: 10, padding: '14px 16px', background: 'rgba(255,255,255,0.015)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>6-Axis Deep Company Research Prompt</div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>Ready for Perplexity / Web Research before interviews</div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => copyText(beyond_cv.deep_research_prompt, 'deep')}
            >
              {copiedKey === 'deep' ? '✓ Prompt Copied' : '📋 Copy Prompt'}
            </button>
          </div>
          <pre style={{
            whiteSpace: 'pre-wrap',
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            lineHeight: 1.55,
            background: 'var(--input-bg)',
            padding: '12px 14px',
            borderRadius: 8,
            border: '1px solid var(--hairline)',
            color: 'var(--ink-soft)',
            margin: 0
          }}>
            {beyond_cv.deep_research_prompt}
          </pre>
        </div>
      )}

      {/* OUTREACH & EMAIL DRAFTS TAB */}
      {activeSubTab === 'outreach' && beyond_cv && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontSize: 11.5, color: '#34d399', background: 'rgba(52, 211, 153, 0.08)', border: '1px solid rgba(52, 211, 153, 0.25)', padding: '8px 12px', borderRadius: 8 }}>
            🟢 {hitl_guarantee}
          </div>

          {/* LinkedIn <=300 Char Power Moves */}
          <div style={{ border: '1px solid var(--hairline)', borderRadius: 10, padding: '12px 14px', background: 'rgba(255,255,255,0.015)' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-faint)', marginBottom: 8 }}>
              LinkedIn Connection Power Moves (≤ 300 Characters)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(beyond_cv.linkedin_outreach || []).map((draft, i) => (
                <div key={i} style={{ background: 'var(--input-bg)', border: '1px solid var(--hairline)', borderRadius: 8, padding: '10px 12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <strong style={{ fontSize: 12.5, color: 'var(--ink)' }}>{draft.target}</strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11, color: draft.char_count <= 300 ? 'var(--green)' : '#ef4444' }}>
                        {draft.char_count}/300 chars
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ fontSize: 11, padding: '2px 8px' }}
                        onClick={() => copyText(draft.message, `li-${i}`)}
                      >
                        {copiedKey === `li-${i}` ? '✓ Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', lineHeight: 1.5 }}>{draft.message}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Formal Application Email Draft */}
          {beyond_cv.email_draft && (
            <div style={{ border: '1px solid var(--hairline)', borderRadius: 10, padding: '12px 14px', background: 'rgba(255,255,255,0.015)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-faint)' }}>
                  Formal Application / Referral Email Draft (Draft Only)
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  style={{ fontSize: 11 }}
                  onClick={() => copyText(`Subject: ${beyond_cv.email_draft.subject}\n\n${beyond_cv.email_draft.body}`, 'email-all')}
                >
                  {copiedKey === 'email-all' ? '✓ Email Copied' : '📋 Copy Full Email'}
                </button>
              </div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)', marginBottom: 6 }}>
                Subject: {beyond_cv.email_draft.subject}
              </div>
              <pre style={{
                whiteSpace: 'pre-wrap',
                fontFamily: 'inherit',
                fontSize: 12,
                lineHeight: 1.55,
                background: 'var(--input-bg)',
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid var(--hairline)',
                color: 'var(--ink-soft)',
                margin: 0
              }}>
                {beyond_cv.email_draft.body}
              </pre>
              <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--ink-faint)' }}>
                <strong>Attachment Checklist:</strong> {(beyond_cv.email_draft.attachment_checklist || []).join(' · ')}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

