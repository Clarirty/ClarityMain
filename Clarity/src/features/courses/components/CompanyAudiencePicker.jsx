import React, { useEffect, useState } from 'react';
import { Alert } from '@/components/feedback';
import { MultiSearchSelect } from '@/components/form';
import { Building2 } from 'lucide-react';
import { lookupCourseCompanies, searchCourseCompanies } from '../services/courseService';

export default function CompanyAudiencePicker({ selected, onChange, companies, isDeveloper }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ query: null, items: [], hasMore: false, error: null });
  const [known, setKnown] = useState(() => new Map(companies.map(company => [company.id, company.name])));
  const [lookup, setLookup] = useState({ key: '', missing: [], error: null });
  const [retry, setRetry] = useState(0);
  const selectedKey = selected.join(',');
  const trimmedQuery = query.trim();
  const displayed = results.query === trimmedQuery ? results.items.filter(company => !selected.includes(company.id)) : [];
  const invalid = lookup.key === selectedKey ? lookup.missing : [];

  useEffect(() => {
    if (!isDeveloper) return undefined;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      searchCourseCompanies(trimmedQuery, controller.signal)
        .then(response => setResults({ query: trimmedQuery, items: response.items, hasMore: response.has_more, error: null }))
        .catch(error => { if (!controller.signal.aborted) setResults({ query: trimmedQuery, items: [], hasMore: false, error }); });
    }, trimmedQuery ? 220 : 0);
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [trimmedQuery, isDeveloper, retry]);

  useEffect(() => {
    if (!isDeveloper || !selected.length) return undefined;
    const controller = new AbortController();
    const batches = Array.from({ length: Math.ceil(selected.length / 100) }, (_, index) => selected.slice(index * 100, (index + 1) * 100));
    Promise.all(batches.map(batch => lookupCourseCompanies(batch, controller.signal)))
      .then(groups => {
        const found = groups.flat();
        const names = new Map(found.map(company => [company.id, company.name]));
        setKnown(previous => new Map([...previous, ...names]));
        setLookup({ key: selectedKey, missing: selected.filter(id => !names.has(id)), error: null });
      })
      .catch(error => { if (!controller.signal.aborted) setLookup({ key: selectedKey, missing: [], error }); });
    return () => controller.abort();
  }, [selected, selectedKey, isDeveloper, retry]);

  // Recuerda el nombre de cada empresa añadida (la búsqueda cambia y ya no la traería).
  const change = ids => {
    const names = new Map(results.items.map(company => [company.id, company.name]));
    setKnown(previous => {
      const next = new Map(previous);
      ids.forEach(id => { if (names.has(id)) next.set(id, names.get(id)); });
      return next;
    });
    onChange(ids);
  };

  const nameOf = id => known.get(id) || companies.find(company => company.id === id)?.name;
  const searching = results.query !== trimmedQuery;

  return <div className="course-publication__picker">
    {lookup.error && <Alert variant="warning">No pudimos verificar todas las empresas seleccionadas. <button type="button" className="course-publication__retry" onClick={() => setRetry(value => value + 1)}>Reintentar</button></Alert>}
    {invalid.length > 0 && <Alert variant="warning">{invalid.length === 1 ? 'Una empresa' : `${invalid.length} empresas`} ya no está disponible. Quita las fichas marcadas antes de publicar.</Alert>}
    {isDeveloper && results.error && !searching && <Alert variant="warning">No pudimos buscar empresas. <button type="button" className="course-publication__retry" onClick={() => setRetry(value => value + 1)}>Reintentar</button></Alert>}
    <MultiSearchSelect
      placeholder="Buscar empresa para añadir…"
      inputLabel="Buscar organizaciones destinatarias"
      options={displayed.map(company => ({ value: company.id, label: company.name, icon: <Building2 size={15} /> }))}
      selected={selected}
      selectedItems={selected.map(id => ({ value: id, label: nameOf(id) || 'Verificando empresa…', icon: <Building2 size={14} />, invalid: invalid.includes(id) }))}
      onChange={change}
      onQueryChange={setQuery}
      menuMessage={searching ? 'Buscando empresas…' : results.error ? 'No pudimos buscar empresas.' : null}
      emptyText={results.items.length ? 'Las coincidencias ya están añadidas.' : 'No encontramos empresas con ese nombre.'}
      chipsLabel="Organizaciones seleccionadas"
      readOnly={!isDeveloper}
      limit={30}
    />
    <p className="form-hint" role="status">
      {selected.length ? `${selected.length} ${selected.length === 1 ? 'empresa añadida' : 'empresas añadidas'}.` : 'Añade al menos una empresa antes de publicar.'}
      {isDeveloper && results.hasMore && !searching ? ' Hay más empresas: escribe parte del nombre para encontrarlas.' : ''}
    </p>
  </div>;
}
