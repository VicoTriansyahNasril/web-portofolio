#!/usr/bin/env bash
# Common functions and variables for all scripts

# Get repository root, with fallback for non-git repositories
get_repo_root() {
    if git rev-parse --show-toplevel >/dev/null 2>&1; then
        git rev-parse --show-toplevel
    else
        # Fall back to script location for non-git repos
        local script_dir="$(CDPATH="" cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
        (cd "$script_dir/../../.." && pwd)
    fi
}

# Get current branch, with fallback for non-git repositories
# Resolve the active feature identity, decoupled from the git branch.
#
# Under the zero-git-change default, /rudis.specify stays on the current git
# branch (e.g. main/master) and only scaffolds specs/<name>/. The feature
# identity therefore cannot come from the git branch alone. Resolution order:
#   1. RUDIS_FEATURE env var          (explicit override, wins over everything)
#   2. git branch, IF it looks like a feature branch (^NNN-)
#   3. .rudis/.current-feature file   (pointer written by create-new-feature.sh)
#   4. latest specs/NNN-* directory   (works in git AND non-git repos)
#   5. "main"                         (final fallback)
get_current_branch() {
    # 1. Explicit override
    if [[ -n "${RUDIS_FEATURE:-}" ]]; then
        echo "$RUDIS_FEATURE"
        return
    fi

    # 2. A real feature branch (opt-in via --create-branch) wins
    if git rev-parse --abbrev-ref HEAD >/dev/null 2>&1; then
        local git_branch
        git_branch=$(git rev-parse --abbrev-ref HEAD)
        if [[ "$git_branch" =~ ^[0-9]{3}- ]]; then
            echo "$git_branch"
            return
        fi
    fi

    local repo_root=$(get_repo_root)

    # 3. Pointer file written by the last /rudis.specify
    local pointer_file="$repo_root/.rudis/.current-feature"
    if [[ -f "$pointer_file" ]]; then
        local pointer
        pointer=$(head -n1 "$pointer_file" 2>/dev/null | tr -d '[:space:]')
        if [[ "$pointer" =~ ^[0-9]{3}- ]]; then
            echo "$pointer"
            return
        fi
    fi

    # 4. Latest specs/NNN-* directory (git or non-git)
    local specs_dir="$repo_root/specs"
    if [[ -d "$specs_dir" ]]; then
        local latest_feature=""
        local highest=0

        for dir in "$specs_dir"/*; do
            if [[ -d "$dir" ]]; then
                local dirname=$(basename "$dir")
                if [[ "$dirname" =~ ^([0-9]{3})- ]]; then
                    local number=${BASH_REMATCH[1]}
                    number=$((10#$number))
                    if [[ "$number" -gt "$highest" ]]; then
                        highest=$number
                        latest_feature=$dirname
                    fi
                fi
            fi
        done

        if [[ -n "$latest_feature" ]]; then
            echo "$latest_feature"
            return
        fi
    fi

    echo "main"  # Final fallback
}

# Check if we have git available
has_git() {
    git rev-parse --show-toplevel >/dev/null 2>&1
}

# Escape a string for safe interpolation inside a JSON double-quoted value so that paths
# containing a backslash or double quote can't produce invalid JSON. bash 3.2-compatible.
json_escape() {
    local s="$1"
    s="${s//\\/\\\\}"   # backslash    -> \\   (must run first)
    s="${s//\"/\\\"}"   # double quote -> \"
    printf '%s' "$s"
}

check_feature_branch() {
    local branch="$1"
    local has_git_repo="$2"

    # For non-git repos, we can't enforce branch naming but still provide output
    if [[ "$has_git_repo" != "true" ]]; then
        echo "[rudis] Warning: Git repository not detected; skipped branch validation" >&2
        return 0
    fi

    if [[ ! "$branch" =~ ^[0-9]{3}- ]]; then
        echo "ERROR: No active feature resolved (got: '$branch')." >&2
        echo "Run /rudis.specify first — it scaffolds specs/NNN-name/ and records the active feature." >&2
        echo "Or target one explicitly: RUDIS_FEATURE=NNN-name <command>" >&2
        return 1
    fi

    return 0
}

get_feature_dir() { echo "$1/specs/$2"; }

# Find feature directory by numeric prefix instead of exact branch match
# This allows multiple branches to work on the same spec (e.g., 004-fix-bug, 004-add-feature)
find_feature_dir_by_prefix() {
    local repo_root="$1"
    local branch_name="$2"
    local specs_dir="$repo_root/specs"

    # Extract numeric prefix from branch (e.g., "004" from "004-whatever")
    if [[ ! "$branch_name" =~ ^([0-9]{3})- ]]; then
        # If branch doesn't have numeric prefix, fall back to exact match
        echo "$specs_dir/$branch_name"
        return
    fi

    local prefix="${BASH_REMATCH[1]}"

    # Search for directories in specs/ that start with this prefix
    local matches=()
    if [[ -d "$specs_dir" ]]; then
        for dir in "$specs_dir"/"$prefix"-*; do
            if [[ -d "$dir" ]]; then
                matches+=("$(basename "$dir")")
            fi
        done
    fi

    # Handle results
    if [[ ${#matches[@]} -eq 0 ]]; then
        # No match found - return the branch name path (will fail later with clear error)
        echo "$specs_dir/$branch_name"
    elif [[ ${#matches[@]} -eq 1 ]]; then
        # Exactly one match - perfect!
        echo "$specs_dir/${matches[0]}"
    else
        # Multiple matches - this shouldn't happen with proper naming convention
        echo "ERROR: Multiple spec directories found with prefix '$prefix': ${matches[*]}" >&2
        echo "Please ensure only one spec directory exists per numeric prefix." >&2
        echo "$specs_dir/$branch_name"  # Return something to avoid breaking the script
    fi
}

get_feature_paths() {
    local repo_root=$(get_repo_root)
    local current_branch=$(get_current_branch)
    local has_git_repo="false"

    if has_git; then
        has_git_repo="true"
    fi

    # Use prefix-based lookup to support multiple branches per spec
    local feature_dir=$(find_feature_dir_by_prefix "$repo_root" "$current_branch")

    cat <<EOF
REPO_ROOT='$repo_root'
CURRENT_BRANCH='$current_branch'
HAS_GIT='$has_git_repo'
FEATURE_DIR='$feature_dir'
FEATURE_SPEC='$feature_dir/spec.md'
IMPL_PLAN='$feature_dir/plan.md'
TASKS='$feature_dir/tasks.md'
RESEARCH='$feature_dir/research.md'
DATA_MODEL='$feature_dir/data-model.md'
QUICKSTART='$feature_dir/quickstart.md'
CONTRACTS_DIR='$feature_dir/contracts'
EOF
}

check_file() { [[ -f "$1" ]] && echo "  ✓ $2" || echo "  ✗ $2"; }
check_dir() { [[ -d "$1" && -n $(ls -A "$1" 2>/dev/null) ]] && echo "  ✓ $2" || echo "  ✗ $2"; }

