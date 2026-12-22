// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Entities;

public sealed class TournamentEvent : Entity<int>
{
    public string Title { get; private set; }
}
