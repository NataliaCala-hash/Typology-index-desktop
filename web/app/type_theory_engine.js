// web/app/type_theory_engine.js
// Mathematical Type Theory Engine (Martin-Löf Dependent Types: Pi, Sigma, Id, Universe,
// Lambda / Elimination / Computation Rules) with Bidirectional LaTeX <-> Python Translation.
window.TypeTheoryEngine = (() => {
  const TYPE_TEMPLATES = {
    pi_dep: {
      label: 'Dependent Product (Pi: (x : A) -> B(x))',
      context: 'x : A',
      term: 'lam x => f(x)',
      typeExpr: 'Pi(x : A). B(x)'
    },
    sigma_dep: {
      label: 'Dependent Pair / Sigma ((x : A) * B(x))',
      context: 'A : Type, B : A -> Type',
      term: 'pair(a, b)',
      typeExpr: 'Sigma(x : A). B(x)'
    },
    id_path: {
      label: 'Identity / Path Type (Id_A(a, b) & refl)',
      context: 'a : A, b : A',
      term: 'refl(a)',
      typeExpr: 'Id(A, a, b)'
    },
    j_elim: {
      label: 'Path Induction / J-Eliminator',
      context: 'C : (x : A) -> (y : A) -> Id(A, x, y) -> Type',
      term: 'J(C, c_refl, a, b, p)',
      typeExpr: 'C(a, b, p)'
    },
    fn_arrow: {
      label: 'Simple / Arrow Function Type (A -> B)',
      context: 'f : A -> B, x : A',
      term: 'app(f, x)',
      typeExpr: 'B'
    },
    universe_lvl: {
      label: 'Universe Hierarchy Judgment (A : Type_i)',
      context: 'Γ',
      term: 'Pi(x : A). B(x)',
      typeExpr: 'Type_1'
    }
  };

  function toLatex(spec = {}) {
    const ctx = String(spec.context || 'Γ').trim();
    const term = String(spec.term || 't').trim();
    const typ = String(spec.typeExpr || 'T').trim();

    const typTex = typ
      .replace(/\bPi\s*\(\s*([^:)]+)\s*:\s*([^)]+)\s*\)\s*\.?\s*(.+)$/i, '\\prod_{($1 : $2)} $3')
      .replace(/\bSigma\s*\(\s*([^:)]+)\s*:\s*([^)]+)\s*\)\s*\.?\s*(.+)$/i, '\\sum_{($1 : $2)} $3')
      .replace(/\bId\s*\(\s*([^,]+),\s*([^,]+),\s*([^)]+)\s*\)/i, '\\mathrm{Id}_{$1}($2, $3)')
      .replace(/\bType_(\d+)\b/g, '\\mathcal{U}_{$1}')
      .replace(/\bType\b/g, '\\mathcal{U}')
      .replace(/->/g, '\\to ');

    const termTex = term
      .replace(/\blam\s+([a-zA-Z0-9_]+)\s*=>\s*(.+)$/i, '\\lambda $1.\\, $2')
      .replace(/\brefl\s*\(\s*([^)]+)\s*\)/i, '\\mathrm{refl}_{$1}')
      .replace(/\bfst\s*\(\s*([^)]+)\s*\)/i, '\\pi_1($1)')
      .replace(/\bsnd\s*\(\s*([^)]+)\s*\)/i, '\\pi_2($1)');

    return `${ctx} \\vdash ${termTex} : ${typTex}`;
  }

  function toPython(spec = {}) {
    const ctx = String(spec.context || 'Gamma').trim();
    const term = String(spec.term || 't').trim();
    const typ = String(spec.typeExpr || 'T').trim();

    return `# Bidirectional Mathematical Type Theory Model (Python)
# Context (Gamma): ${ctx}
# Judgment: (${term}) : (${typ})

from dataclasses import dataclass
from typing import Any, Callable, Generic, TypeVar

A = TypeVar("A")
B = TypeVar("B")

@dataclass(frozen=True)
class Universe:
    level: int = 0
    def __repr__(self) -> str:
        return f"Type_{self.level}"

@dataclass(frozen=True)
class PiType(Generic[A, B]):
    var_name: str
    domain: Any
    codomain_fn: Callable[[Any], Any]

@dataclass(frozen=True)
class SigmaType(Generic[A, B]):
    var_name: str
    fst_type: Any
    snd_type_fn: Callable[[Any], Any]

@dataclass(frozen=True)
class IdType(Generic[A]):
    carrier: Any
    lhs: Any
    rhs: Any

@dataclass(frozen=True)
class SigmaPair:
    fst: Any
    snd: Any

@dataclass(frozen=True)
class ReflProof:
    term: Any

def lam(fn: Callable[[Any], Any]) -> Callable[[Any], Any]:
    return fn

def app(fn: Callable[[Any], Any], arg: Any) -> Any:
    return fn(arg)

def j_elim(motive: Any, base_refl: Any, left: Any, right: Any, path_proof: ReflProof) -> Any:
    if isinstance(path_proof, ReflProof) and left == right:
        return base_refl
    return {"J": motive, "left": left, "right": right, "proof": path_proof}

# Active specification metadata
SPEC = {
    "context": ${JSON.stringify(ctx)},
    "term": ${JSON.stringify(term)},
    "typeExpr": ${JSON.stringify(typ)},
}
`;
  }

  function parseFromLatexOrPython(rawText, fallback = {}) {
    const txt = String(rawText || '').trim();
    if (!txt) return { ...fallback };

    // 1. Try LaTeX judgment form: CTX \vdash TERM : TYPE
    const turnstileMatch = txt.match(/(.+?)\\vdash\s*(.+?)\s*:\s*(.+)$/);
    if (turnstileMatch) {
      const context = turnstileMatch[1].replace(/^\$+|\$+$/g, '').trim();
      const term = turnstileMatch[2]
        .replace(/\\lambda\s+([a-zA-Z0-9_]+)\.\s*\\?,?\s*/g, 'lam $1 => ')
        .replace(/\\mathrm\{refl\}_\{([^}]+)\}/g, 'refl($1)')
        .replace(/\\pi_1\(([^)]+)\)/g, 'fst($1)')
        .replace(/\\pi_2\(([^)]+)\)/g, 'snd($1)')
        .trim();
      const typeExpr = turnstileMatch[3]
        .replace(/\\prod_\{\(([^:]+)\s*:\s*([^)]+)\)\}\s*/g, 'Pi($1 : $2). ')
        .replace(/\\sum_\{\(([^:]+)\s*:\s*([^)]+)\)\}\s*/g, 'Sigma($1 : $2). ')
        .replace(/\\mathrm\{Id\}_\{([^}]+)\}\(([^,]+),\s*([^)]+)\)/g, 'Id($1, $2, $3)')
        .replace(/\\mathcal\{U\}_\{(\d+)\}/g, 'Type_$1')
        .replace(/\\mathcal\{U\}/g, 'Type')
        .replace(/\\to/g, '->')
        .replace(/\$+$/g, '')
        .trim();
      return { context, term, typeExpr };
    }

    // 2. Try extracting SPEC fields from Python code
    const ctxPy = txt.match(/"context"\s*:\s*"([^"]*)"/);
    const termPy = txt.match(/"term"\s*:\s*"([^"]*)"/);
    const typPy = txt.match(/"typeExpr"\s*:\s*"([^"]*)"/);
    if (ctxPy || termPy || typPy) {
      return {
        context: ctxPy ? ctxPy[1] : (fallback.context || 'Γ'),
        term: termPy ? termPy[1] : (fallback.term || 't'),
        typeExpr: typPy ? typPy[1] : (fallback.typeExpr || 'T')
      };
    }

    return { ...fallback };
  }

  function composeTypeJudgments(leftSpec, rightSpec) {
    const rType = String(rightSpec?.typeExpr || '').trim();
    const lType = String(leftSpec?.typeExpr || '').trim();
    const arrowMatch = rType.match(/^([^-\s]+)\s*->\s*(.+)$/) || lType.match(/^([^-\s]+)\s*->\s*(.+)$/);
    const composedType = arrowMatch ? arrowMatch[2].trim() : `Sigma(x : ${lType || 'A'}). ${rType || 'B'}`;
    const composedTerm = `app(${leftSpec?.term || 'f'}, ${rightSpec?.term || 'x'})`;
    return {
      context: leftSpec?.context || rightSpec?.context || 'Γ',
      term: composedTerm,
      typeExpr: composedType
    };
  }

  return {
    TYPE_TEMPLATES,
    toLatex,
    toPython,
    parseFromLatexOrPython,
    composeTypeJudgments
  };
})();