import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { BrainCircuit, Code2, Cpu, Database, Network, Sparkles, ArrowRight, Clock3, Check, AudioLines, ShieldCheck } from 'lucide-react';
import { subjects, defaultSetup, routeHead, type VivaSetup } from '@/lib/viva';
import { DemoNotice, PageHeading, Panel } from '@/components/vivamate/shared';

export const Route = createFileRoute('/setup')({
  head: () => routeHead('Set up your viva', 'Choose a subject, difficulty, and duration for your next viva practice.'),
  component: Setup,
});

const icons = [BrainCircuit, Code2, Cpu, Database, Network, Sparkles, BrainCircuit, Code2];

function Setup() {
  const [setup, setSetup] = useState<VivaSetup>(defaultSetup);
  const navigate = useNavigate();
  return <>
    <PageHeading eyebrow="MAKE ROOM FOR PROGRESS" title="Your viva. Your pace." subtitle="Choose your focus. VivaMate will create a live examiner session."/>
    <div className="setup-layout">
      <Panel className="setup-panel">
        <div className="section-label"><span>01</span><h2>Choose your subject</h2></div>
        <div className="subject-options">{subjects.map((s, i) => {
          const Icon = icons[i] ?? BrainCircuit;
          return <button key={s} className={`subject-option ${setup.subject === s ? 'selected' : ''}`} aria-pressed={setup.subject === s} onClick={() => setSetup({ ...setup, subject: s })}><Icon size={24}/><strong>{s}</strong>{setup.subject === s && <Check size={16} className="selection-check"/>}</button>;
        })}</div>
        <div className="section-label"><span>02</span><h2>Set your difficulty</h2></div>
        <div className="choice-row">{(['Beginner', 'Intermediate', 'Advanced'] as const).map((d, i) => <button className={`choice ${setup.difficulty === d ? 'selected' : ''}`} aria-pressed={setup.difficulty === d} key={d} onClick={() => setSetup({ ...setup, difficulty: d })}><strong>{d}</strong><small>{['Build the foundations', 'Connect the concepts', 'Challenge your depth'][i]}</small></button>)}</div>
        <div className="section-label"><span>03</span><h2>Make time to practice</h2></div>
        <div className="choice-row">{([5, 10, 15] as const).map(d => <button key={d} className={`choice duration-choice ${setup.duration === d ? 'selected' : ''}`} aria-pressed={setup.duration === d} onClick={() => setSetup({ ...setup, duration: d })}><Clock3 size={17}/><strong>{d} minutes</strong></button>)}</div>
      </Panel>
      <div>
        <Panel className="setup-summary">
          <span className="summary-icon"><AudioLines size={27}/></span><h2>A session just for you</h2><p>Small steps. Real confidence.</p>
          <dl><div><dt>Subject</dt><dd>{setup.subject}</dd></div><div><dt>Difficulty</dt><dd>{setup.difficulty}</dd></div><div><dt>Duration</dt><dd>{setup.duration} minutes</dd></div></dl>
          <button className="primary-button" onClick={() => navigate({ to: '/viva', search: { subject: setup.subject, difficulty: setup.difficulty, duration: setup.duration } })}>Start viva<ArrowRight size={17}/></button>
          <div className="connection-note"><ShieldCheck size={16}/><span>Voice requires Gradium credentials in the backend. Typed answers remain available.</span></div>
        </Panel>
        <div className="setup-tip"><Sparkles size={17}/><p>There’s no perfect answer on the first try. That’s why we practice.</p></div>
      </div>
    </div>
    <DemoNotice>Live viva sessions use backend services. Dashboard history and scores remain illustrative until persistent accounts are connected.</DemoNotice>
  </>;
}
