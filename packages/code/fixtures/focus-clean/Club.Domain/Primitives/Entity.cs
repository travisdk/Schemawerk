// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Primitives;

public abstract class Entity<TId>
{
    public TId Id { get; protected set; }
}
