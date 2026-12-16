/**
 * Servicio de Emparejamiento Semántico y Reglas de Habilidades por Cargo
 * Encapsula la inferencia de nivel jerárquico, hash determinista y cobertura de las 5 categorías.
 */

const FORBIDDEN_LEADERSHIP_TERMS = [
  'liderazgo de equipo', 'liderazgo situacional', 'gestión del cambio organizacional',
  'negociación con stakeholders', 'toma de decisiones estratégicas', 'dirección de personas',
  'gestión de equipos', 'coordinación de personal', 'liderazgo'
];

export function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function getHierarchyLevel(jobTitle) {
  const t = (jobTitle || '').toLowerCase();
  if (t.includes('gerente') || t.includes('director') || t.includes('vicepresidente') || t.includes('vp') || t.includes('ceo') || t.includes('cfo') || t.includes('cto')) {
    return 'executive';
  }
  if (t.includes('jefe') || t.includes('coordinador') || t.includes('líder') || t.includes('lider') || t.includes('supervisor') || t.includes('manager') || t.includes('lead')) {
    return 'leadership';
  }
  if (t.includes('analista') || t.includes('especialista') || t.includes('consultor') || t.includes('ingeniero') || t.includes('desarrollador') || t.includes('profesional')) {
    return 'analyst';
  }
  return 'operational';
}

export function groupByCategory(skills) {
  return skills.reduce((acc, s) => {
    const key = s.categoryName;
    if (!acc[key]) acc[key] = [];
    acc[key].push(s);
    return acc;
  }, {});
}

export function localSkillMatchByCategory(jobTitle, availableSkills) {
  const level = getHierarchyLevel(jobTitle);
  const cleanTitle = (jobTitle || '').trim().toLowerCase();
  const titleHash = hashString(cleanTitle);

  const titleWords = cleanTitle.split(/\s+/).filter(w => w.length >= 2);

  const synonymMap = {
    'documental': ['archivo', 'ofimática', 'organización', 'gestión', 'documento', 'proceso'],
    'auxiliar': ['asistencia', 'soporte', 'operación', 'ejecución', 'cumplimiento', 'tarea'],
    'asistente': ['soporte', 'organización', 'operación', 'agenda', 'comunicación'],
    'analista': ['análisis', 'datos', 'reporte', 'evaluación', 'métricas', 'investigación'],
    'desarrollador': ['programación', 'código', 'software', 'web', 'desarrollo', 'git', 'api'],
    'frontend': ['ui', 'ux', 'web', 'css', 'javascript', 'react', 'diseño'],
    'backend': ['base de datos', 'sql', 'api', 'servidor', 'lógica', 'python', 'node'],
    'contable': ['contabilidad', 'finanzas', 'excel', 'impuestos', 'facturación', 'reporte'],
    'jefe': ['equipo', 'liderazgo', 'planeación', 'recursos', 'supervisión'],
    'gerente': ['estrategia', 'visión', 'negocio', 'cambio', 'directivo']
  };

  const expandedKeywords = new Set(titleWords);
  titleWords.forEach(w => {
    if (synonymMap[w]) {
      synonymMap[w].forEach(syn => expandedKeywords.add(syn));
    }
  });

  const keywordsArray = Array.from(expandedKeywords);

  const validSkills = availableSkills.filter(s => {
    if (level === 'operational') {
      const name = s.skill.toLowerCase();
      if (FORBIDDEN_LEADERSHIP_TERMS.some(term => name.includes(term))) {
        return false;
      }
    }
    return true;
  });

  const scoredSkills = validSkills.map((s, idx) => {
    const text = `${s.skill} ${s.description || ''} ${s.categoryName || ''} ${s.subcategoryName || ''}`.toLowerCase();
    let score = 0;

    keywordsArray.forEach(kw => {
      if (text.includes(kw)) score += 3;
    });

    const deterministicBonus = ((titleHash + idx * 17) % 100) / 100;
    return { ...s, score: score + deterministicBonus };
  });

  const grouped = groupByCategory(scoredSkills);
  const result = [];
  const usedSubcategories = new Set();

  // 1. Tomar máximo 2 de Blandas (máximo 1 por subcategoría)
  const softSkills = (grouped['Blandas'] || []).sort((a, b) => b.score - a.score);
  let softCount = 0;
  for (const s of softSkills) {
    if (softCount >= 2) break;
    const subKey = s.subcategoryId || s.subcategoryName;
    if (!usedSubcategories.has(subKey)) {
      usedSubcategories.add(subKey);
      result.push(s);
      softCount++;
    }
  }

  // 2. Tomar Herramientas Técnicas y Digitales más relevantes para el cargo
  const techSkills = (grouped['Técnicas y Digitales'] || []).sort((a, b) => b.score - a.score);
  for (const s of techSkills) {
    const subKey = s.subcategoryId || s.subcategoryName;
    if (!usedSubcategories.has(subKey)) {
      usedSubcategories.add(subKey);
      result.push(s);
    }
  }

  // 3. Tomar el resto por puntaje descendente
  for (const [catName, catSkills] of Object.entries(grouped)) {
    if (catName === 'Blandas' || catName === 'Técnicas y Digitales') continue;
    const sorted = catSkills.sort((a, b) => b.score - a.score);
    for (const s of sorted) {
      const subKey = s.subcategoryId || s.subcategoryName;
      if (!usedSubcategories.has(subKey)) {
        usedSubcategories.add(subKey);
        result.push(s);
      }
    }
  }

  return result.slice(0, 9).map(s => s.id);
}
