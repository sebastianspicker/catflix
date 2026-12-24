import { useState } from 'react';
import type { ContentManifest } from '../../catalogue/model';
import { comparisonVariant, type VariantSelection } from '../../domain';
import type { ComparisonDimension, ComparisonSide } from '../session';
import { useModalDialog } from '../../ui/useModalDialog';

interface CuratorPanelProps {
  manifests: readonly ContentManifest[];
  onClose: () => void;
  onStart: (_sceneId: ContentManifest['id'], _variant: VariantSelection, _comparison: { dimension: ComparisonDimension; side: ComparisonSide }) => void;
}

const variantFor = (dimension: ComparisonDimension, order: 'a' | 'b'): VariantSelection =>
  comparisonVariant(dimension === 'contrast' ? 'figureGround' : 'motion', order);

function dimensionLabel(dimension: ComparisonDimension): string {
  if (dimension === 'motion') return 'Motion intermittency';
  return dimension;
}

export function CuratorPanel({ manifests, onClose, onStart }: CuratorPanelProps) {
  const [sceneId, setSceneId] = useState(manifests[0]!.id);
  const [dimension, setDimension] = useState<ComparisonDimension>('contrast');
  const [order, setOrder] = useState<'a' | 'b'>('a');
  const dialogRef = useModalDialog<HTMLElement>(onClose);
  const variant = variantFor(dimension, order);
  return <div className="modal-backdrop" role="presentation"><section ref={dialogRef} className="dialog" role="dialog" aria-modal="true" aria-labelledby="curator-title" tabIndex={-1}>
    <header className="dialog-head"><button className="dialog-close" type="button" aria-label="Close curator" onClick={onClose}>×</button><h2 id="curator-title">One change.<br />Two observations.</h2><p>Curator tools</p></header>
    <p className="plain-language">Show the same scene twice and change one thing. Each session records one side; the other stays open until you run it yourself.</p>
    <div className="comparison-form"><label>Scene<select value={sceneId} onChange={(event) => { setSceneId(event.target.value as ContentManifest['id']); }}>{manifests.map((item) => <option value={item.id} key={item.id}>{item.catalogue.displayTitle}</option>)}</select></label><fieldset><legend>What changes</legend>{(['contrast', 'motion'] as ComparisonDimension[]).map((item) => <label key={item}><input type="radio" name="dimension" value={item} checked={dimension === item} onChange={() => { setDimension(item); }} /><span>{dimensionLabel(item)}</span></label>)}</fieldset><fieldset><legend>Run</legend><label><input type="radio" name="order" checked={order === 'a'} onChange={() => { setOrder('a'); }} /><span>A: as it is</span></label><label><input type="radio" name="order" checked={order === 'b'} onChange={() => { setOrder('b'); }} /><span>B: with the change</span></label></fieldset></div>
    <div className="comparison-preview"><span>This run</span><strong>{variant.figureGround} contrast · {variant.motion} motion · sound {variant.sound} · {variant.novelty}</strong></div><div className="modal-actions"><button className="text-button" type="button" onClick={onClose}>Cancel</button><button className="primary-button" type="button" onClick={() => { onStart(sceneId, variant, { dimension, side: order }); }}>Prepare this run</button></div>
  </section></div>;
}
