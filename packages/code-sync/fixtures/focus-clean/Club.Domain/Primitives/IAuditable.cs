// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Primitives;

public interface IAuditable
{
    DateTime CreatedAt { get; }
}
