import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Check, ArrowRight, TrendingUp, Target, Lightbulb, Sparkles } from 'lucide-react';
import { DemoNotice, PageHeading, Panel, PrimaryLink } from '@/components/vivamate/shared';
import { routeHead } from '@/lib/viva';
import { createVivaApi, type VivaResult } from '@/lib/viva-api';
export const Route = createFileRoute('/results')({
  validateSearch: (s: Record<string, unknown>) => typeof s['sessionId'] === 'string'
    ? { sessionId: s['sessionId'] }
    : {},
  head: () => routeHead('Viva results', 'Review your viva evaluation and improvement recommendations.'),
  component: Results,
});

const apiBase = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? 'http://127.0.0.1:8000';
const api = createVivaApi(apiBase, async () => null);

function Results() {
  const search = Route.useSearch();
  const [result, setResult] = useState<VivaResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!search['sessionId']) {
      setError('No viva session was selected.');
      return;
    }
    api.end(search['sessionId']).then(setResult).catch(err => setError(err instanceof Error ? err.message : 'Could not load results.'));
  }, [search['sessionId']]);

  if (error) return <><PageHeading title="Viva report" subtitle="We could not complete the report."/><DemoNotice>{error}</DemoNotice></>;
  if (!result) return <><PageHeading title="Preparing your viva report" subtitle="Evaluating submitted answers…"/><DemoNotice>Live evaluation is loading from the backend.</DemoNotice></>;

  const metrics = [
    { name: 'Technical accuracy', value: result.technicalAccuracy, text: 'Technical facts and terminology' },
    { name: 'Conceptual understanding', value: result.conceptualUnderstanding, text: 'Depth of reasoning' },
    { name: 'Answer completeness', value: result.answerCompleteness, text: 'Examples and supporting detail' },
    { name: 'Communication clarity', value: result.communicationClarity, text: 'Structure and clarity' },
  ];
  return <>
    <PageHeading eyebrow="REFLECT. REFINE. REPEAT." title="One step closer to confident." subtitle="Live viva evaluation" action={<PrimaryLink>Practice again<ArrowRight size={16}/></PrimaryLink>}/>
    <DemoNotice>{result.evaluationMethod === 'heuristic' ? 'Heuristic fallback evaluation; scores cannot verify technical correctness.' : `Evaluation method: ${result.evaluationMethod}. Scores are separate from microphone transcription quality.`}</DemoNotice>
    <div className="results-top">
      <Panel className="overall-panel"><div className="score-ring"><span>{result.overall}<small>/100</small></span></div><div><span className="eyebrow">OVERALL VIVA SCORE</span><h2>{result.overall >= 80 ? 'A strong foundation.' : result.overall >= 55 ? 'A solid start.' : 'A useful first step.'}</h2><p>Use the feedback below to turn knowledge into confident spoken answers.</p><span className="trend-label"><TrendingUp size={15}/>Backend evaluation complete</span></div></Panel>
      <Panel className="result-summary"><Target size={23}/><h3>Your next focus</h3><p>{result.recommendations[0]}</p></Panel>
    </div>
    <div className="metric-grid">{metrics.map(m => <Panel className="result-metric" key={m.name}><span>{m.name}</span><strong>{m.value}<small>/100</small></strong><div className="bar-track"><i className="blue" style={{ width: `${m.value}%` }}/></div><p>{m.text}</p></Panel>)}</div>
    <div className="feedback-grid">
      <Panel className="feedback-panel"><h2><Check size={20}/>What you did well</h2>{result.strengths.map(t => <div className="feedback-item" key={t}><Check size={16}/><p>{t}</p></div>)}</Panel>
      <Panel className="feedback-panel"><h2><Lightbulb size={20}/>Where you can grow</h2>{result.weaknesses.map(t => <div className="feedback-item improvement" key={t}><ArrowRight size={16}/><p>{t}</p></div>)}</Panel>
    </div>
    <Panel className="recommendations"><span className="summary-icon"><Sparkles size={23}/></span><div><h2>Topics to revise</h2><p>{result.topicsToRevise.join(', ')}</p><h2>Your next small steps</h2><p>{result.recommendations.join(' ')}</p></div><PrimaryLink>Keep practicing<ArrowRight size={16}/></PrimaryLink></Panel>
  </>;
}
