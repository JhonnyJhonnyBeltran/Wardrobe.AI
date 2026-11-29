-- ============================================================================
-- KLOZET: BLOCKS TABLE & BIDIRECTIONAL ROW LEVEL SECURITY (RLS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    blocker_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    blocked_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT blocks_unique_pair UNIQUE (blocker_id, blocked_id)
);

-- Enable RLS
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "Users can see blocks they are involved in" ON public.blocks;
DROP POLICY IF EXISTS "Users can create blocks where they are the blocker" ON public.blocks;
DROP POLICY IF EXISTS "Users can delete blocks where they are the blocker" ON public.blocks;

-- Select policy: User can see if they blocked someone or someone blocked them
CREATE POLICY "Users can see blocks they are involved in"
ON public.blocks FOR SELECT
USING (auth.uid() = blocker_id OR auth.uid() = blocked_id);

-- Insert policy: User can only block others as themselves
CREATE POLICY "Users can create blocks where they are the blocker"
ON public.blocks FOR INSERT
WITH CHECK (auth.uid() = blocker_id);

-- Delete policy: User can only unblock if they were the blocker
CREATE POLICY "Users can delete blocks where they are the blocker"
ON public.blocks FOR DELETE
USING (auth.uid() = blocker_id);

-- Performance indices
CREATE INDEX IF NOT EXISTS idx_blocks_blocker ON public.blocks(blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON public.blocks(blocked_id);
